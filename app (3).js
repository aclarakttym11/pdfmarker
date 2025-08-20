console.log('app.js: Script principal carregado.');

// Variáveis globais (exportadas por outros módulos ou passadas como argumentos)
let pdfDoc = null;
let currentPageNum = 1;
let currentAnnotations = {};
let selectedColor = '#FFFF00';
let selectedAnnotationType = 'highlight';
let pdfFileName = 'documento_marcado.pdf';
let lastSelectedText = '';
let originalPdfFile = null;
let combinedPdfBlob = null;
let currentCombinedPdfUrl = null;
let annotationHistory = [];
const MAX_HISTORY_STATES = 20;
let notePosition = null;

// Referências aos elementos do DOM
const pdfFileInput = document.getElementById('pdf-file-input');
const pdfViewerContainer = document.getElementById('pdf-viewer-container');
const downloadButton = document.getElementById('download-button');
const actionButtons = document.querySelectorAll('.action-button');
const colorPicker = document.getElementById('color-picker');
const loadingOverlay = document.getElementById('loading-overlay');
const noPdfMessage = document.getElementById('no-pdf-message');

// Botões do menu avançado (dropdown)
const translateSelectionButton = document.getElementById('translate-selection-button');
const generateSelectionsPdfButton = document.getElementById('generate-selections-pdf-button');
const advancedMenuButton = document.getElementById('advanced-menu-button');
const advancedMenuDropdown = document.getElementById('advanced-menu-dropdown');

// Outros botões da barra de ferramentas
const undoHighlightButton = document.getElementById('undo-highlight-button');
const clearSelectionButton = document.getElementById('clear-selection-button');
const darkModeToggle = document.getElementById('dark-mode-toggle');
const openAnnotationsPanelButton = document.getElementById('open-annotations-panel-button');
const closeAnnotationsPanelButton = document.getElementById('close-annotations-panel-button');

// Painel de anotações e Modais
const annotationsPanel = document.getElementById('annotations-panel');
const annotationsList = document.getElementById('annotations-list');

const llmSummaryModal = document.getElementById('llm-summary-modal');
const llmModalTitle = document.getElementById('llm-modal-title');
const llmSummaryContent = document.getElementById('llm-summary-content');
const closeLlmSummaryModal = document.getElementById('close-llm-summary-modal');

const addNoteModal = document.getElementById('add-note-modal');
const noteTextArea = document.getElementById('note-text-area');
const saveNoteButton = document.getElementById('save-note-button');
const cancelNoteButton = document.getElementById('cancel-note-button');

const combinedPdfPreviewModal = document.getElementById('combined-pdf-preview-modal');
const combinedPdfIframe = document.getElementById('combined-pdf-iframe');
const downloadCombinedPdfButton = document.getElementById('download-combined-pdf');
const closeCombinedPdfPreviewModal = document.getElementById('close-combined-pdf-preview-modal');

// Configuração do worker do PDF.js
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';

// --- Funções de Utilitário ---
function generateUniqueId() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

function showLoading(show) {
    if (show) {
        loadingOverlay.style.display = 'flex';
    } else {
        loadingOverlay.style.display = 'none';
    }
    console.log(`Loading overlay visibility: ${show ? 'visible' : 'hidden'}`);
}

function displayMessage(message, type = 'info') {
    const messageDiv = document.createElement('div');
    messageDiv.className = `fixed bottom-4 right-4 p-3 rounded-lg shadow-lg text-white ${type === 'error' ? 'bg-red-500' : 'bg-blue-500'} z-50`;
    messageDiv.textContent = message;
    document.body.appendChild(messageDiv);
    setTimeout(() => {
        messageDiv.remove();
    }, 3000);
}

// --- Listeners de Eventos ---
document.addEventListener('DOMContentLoaded', () => {
    console.log('app.js: DOMContentLoaded event fired.');

    pdfFileInput.addEventListener('change', (event) => {
        const file = event.target.files[0];
        if (file) {
            console.log('File selected:', file.name);
            renderPdf(file);
        }
    });

    actionButtons.forEach(button => {
        button.addEventListener('click', () => {
            selectedAnnotationType = button.dataset.type;
            console.log(`Selected annotation type: ${selectedAnnotationType}`);
            actionButtons.forEach(btn => btn.classList.remove('bg-blue-200'));
            button.classList.add('bg-blue-200');
            displayMessage(`Modo de ${selectedAnnotationType} ativado.`, 'info');
        });
    });

    colorPicker.addEventListener('change', (event) => {
        selectedColor = event.target.value;
        console.log(`Selected color: ${selectedColor}`);
    });

    document.addEventListener('click', (event) => {
        if (!advancedMenuButton.contains(event.target) && !advancedMenuDropdown.contains(event.target)) {
            advancedMenuDropdown.classList.add('hidden');
        }
    });

    advancedMenuButton.addEventListener('click', (event) => {
        event.stopPropagation();
        advancedMenuDropdown.classList.toggle('hidden');
    });
    
    downloadButton.addEventListener('click', saveMarkedPdf);
    translateSelectionButton.addEventListener('click', translateSelection);
    generateSelectionsPdfButton.addEventListener('click', generateSelectionsPdf);
    undoHighlightButton.addEventListener('click', undoLastAnnotation);
    clearSelectionButton.addEventListener('click', () => window.getSelection().removeAllRanges());
    darkModeToggle.addEventListener('click', toggleDarkMode);

    if(openAnnotationsPanelButton) {
      openAnnotationsPanelButton.addEventListener('click', toggleAnnotationsPanel);
    }
    if(closeAnnotationsPanelButton) {
      closeAnnotationsPanelButton.addEventListener('click', toggleAnnotationsPanel);
    }

    closeLlmSummaryModal.addEventListener('click', () => llmSummaryModal.classList.add('hidden'));
    saveNoteButton.addEventListener('click', handleSaveNote);
    cancelNoteButton.addEventListener('click', () => addNoteModal.classList.add('hidden'));

    closeCombinedPdfPreviewModal.addEventListener('click', () => {
        combinedPdfPreviewModal.classList.add('hidden');
        if (currentCombinedPdfUrl) {
            URL.revokeObjectURL(currentCombinedPdfUrl);
            currentCombinedPdfUrl = null;
        }
        combinedPdfIframe.src = 'about:blank';
    });
    downloadCombinedPdfButton.addEventListener('click', () => {
        if (combinedPdfBlob) {
            const downloadLink = document.createElement('a');
            downloadLink.href = URL.createObjectURL(combinedPdfBlob);
            downloadLink.download = 'selecoes_compiladas.pdf';
            document.body.appendChild(downloadLink);
            downloadLink.click();
            document.body.removeChild(downloadLink);
        }
    });

    pdfViewerContainer.addEventListener('mouseup', handlePdfMouseUp);
    pdfViewerContainer.addEventListener('dblclick', handlePdfDoubleClick);
});