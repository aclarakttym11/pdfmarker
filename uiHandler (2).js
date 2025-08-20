// uiHandler.js
console.log('uiHandler.js: Script de UI carregado.');

// Dependências de app.js (variáveis globais)
// annotationsPanel, openAnnotationsPanelButton, closeAnnotationsPanelButton,
// llmSummaryModal, llmModalTitle, llmSummaryContent,
// addNoteModal, noteTextArea,
// combinedPdfPreviewModal, combinedPdfIframe,
// darkModeToggle

function toggleDarkMode() {
    document.body.classList.toggle('dark');
    const isDarkMode = document.body.classList.contains('dark');
    localStorage.setItem('darkMode', isDarkMode);
    console.log(`Dark mode toggled to: ${isDarkMode}`);
}

function loadDarkModePreference() {
    const isDarkMode = localStorage.getItem('darkMode') === 'true';
    if (isDarkMode) {
        document.body.classList.add('dark');
    }
}

function toggleAnnotationsPanel() {
    if (annotationsPanel) {
        annotationsPanel.classList.toggle('open');
        if (annotationsPanel.classList.contains('open')) {
            annotationsPanel.classList.remove('hidden'); // Garante que esteja visível
            // Não há `updateAnnotationsPanel` no código fornecido. Isso seria uma função para
            // atualizar a lista de anotações no painel, que precisa ser implementada.
            // updateAnnotationsPanel();
            console.log('Annotations panel opened.');
        } else {
            // Pequeno atraso para a transição terminar antes de ocultar
            setTimeout(() => {
                annotationsPanel.classList.add('hidden');
            }, 300);
            console.log('Annotations panel closed.');
        }
    }
}

// Funções para exibir modais (resumo/tradução, notas, pré-visualização de PDF)
function showLlmModal(title, content) {
    if (llmModalTitle && llmSummaryContent && llmSummaryModal) {
        llmModalTitle.textContent = title;
        llmSummaryContent.innerHTML = content;
        llmSummaryModal.classList.remove('hidden');
        console.log('LLM modal shown.');
    }
}

function showAddNoteModal() {
    if (addNoteModal && noteTextArea) {
        addNoteModal.classList.remove('hidden');
        noteTextArea.focus();
        console.log('Add note modal shown.');
    }
}

function showCombinedPdfPreview(pdfBlob) {
    if (combinedPdfPreviewModal && combinedPdfIframe) {
        combinedPdfBlob = pdfBlob; // Armazena o blob para download
        currentCombinedPdfUrl = URL.createObjectURL(pdfBlob);
        combinedPdfIframe.src = currentCombinedPdfUrl;
        combinedPdfPreviewModal.classList.remove('hidden');
        console.log('Combined PDF preview modal shown.');
    }
}

// Chame esta função assim que o script uiHandler.js for carregado
loadDarkModePreference();