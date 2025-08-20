// annotations.js
console.log('annotations.js: Script de anotações carregado.');

// Dependências de app.js (variáveis globais)
// pdfDoc, currentAnnotations, selectedColor, selectedAnnotationType, lastSelectedText,
// originalPdfFile, annotationHistory, MAX_HISTORY_STATES, notePosition,
// pdfViewerContainer, summarizeSelectionButton, translateSelectionButton,
// addNoteModal, noteTextArea, saveNoteButton, cancelNoteButton,
// llmSummaryModal, llmModalTitle, llmSummaryContent,
// updateAnnotationsPanel, pushAnnotationState, updateUndoButtonState, displayMessage, generateUniqueId
// renderPage (do pdfHandler.js)

// Funções de anotação
function pushAnnotationState() {
    // Adiciona o estado atual das anotações à história
    // Cria uma cópia profunda para não ter referência ao objeto original
    const currentState = JSON.parse(JSON.stringify(currentAnnotations));
    annotationHistory.push(currentState);
    
    // Mantém o histórico em um tamanho máximo
    if (annotationHistory.length > MAX_HISTORY_STATES) {
        annotationHistory.shift(); // Remove o estado mais antigo
    }
    
    updateUndoButtonState();
    updateAnnotationsPanel();
    console.log('annotations.js: Pushed new annotation state. History size:', annotationHistory.length);
}

function drawAnnotationsOnPage(canvas, pageNum, scale) {
    const context = canvas.getContext('2d');
    
    const annotationsOnPage = currentAnnotations[pageNum] || [];
    annotationsOnPage.forEach(annotation => {
        const x = annotation.rect.x * scale;
        const y = annotation.rect.y * scale;
        const width = annotation.rect.width * scale;
        const height = annotation.rect.height * scale;

        if (annotation.type === 'highlight') {
            context.fillStyle = annotation.color + 'CC'; // Opacidade aumentada para 80% (CC) para maior visibilidade
            context.fillRect(x, y, width, height);
        } else if (annotation.type === 'underline') {
            context.strokeStyle = annotation.color || '#000000'; // Preto padrão
            context.lineWidth = 1.5;
            context.beginPath();
            context.moveTo(x, y + height - 2); // Perto da base do texto
            context.lineTo(x + width, y + height - 2);
            context.stroke();
        } else if (annotation.type === 'strikethrough') {
            context.strokeStyle = annotation.color || '#FF0000'; // Vermelho padrão
            context.lineWidth = 1.5;
            context.beginPath();
            context.moveTo(x, y + height / 2); // No meio do texto
            context.lineTo(x + width, y + height / 2);
            context.stroke();
        } else if (annotation.type === 'note') {
            const noteText = annotation.noteContent || 'Nota';
            context.font = '12px sans-serif';
            const textMetrics = context.measureText(noteText);
            const noteWidth = Math.min(textMetrics.width + 10, 150); // Largura máxima de 150px
            const noteHeight = 20;

            context.fillStyle = '#FFA500CC'; // Laranja com opacidade
            context.fillRect(x, y, noteWidth, noteHeight);

            context.fillStyle = '#000000'; // Cor do texto preta
            context.font = '12px sans-serif';
            context.fillText(noteText, x + 5, y + 15);
        }
    });
}

async function handlePdfMouseUp(event) {
    console.log('annotations.js: Mouseup event on PDF viewer container fired.');
    if (!pdfDoc) return;

    const selection = window.getSelection();
    if (selection.rangeCount === 0) {
        lastSelectedText = '';
        if (translateSelectionButton) translateSelectionButton.disabled = true;
        return;
    }

    const range = selection.getRangeAt(0);
    const selectedText = selection.toString().trim();

    const commonAncestorNode = range.commonAncestorContainer;
    const commonAncestorElement = commonAncestorNode.nodeType === Node.ELEMENT_NODE ? commonAncestorNode : commonAncestorNode.parentElement;

    let textLayer = null;
    if (commonAncestorElement) {
        textLayer = commonAncestorElement.closest('.textLayer');
    }

    if (!textLayer) {
        lastSelectedText = '';
        if (translateSelectionButton) translateSelectionButton.disabled = true;
        return;
    }

    const pageWrapper = textLayer.closest('.pdf-page-wrapper');
    if (!pageWrapper) {
        lastSelectedText = '';
        if (translateSelectionButton) translateSelectionButton.disabled = true;
        return;
    }

    if (selectedText.length > 0) {
        lastSelectedText = selectedText;
        if (translateSelectionButton) translateSelectionButton.disabled = false;
        console.log('annotations.js: Text selected:', lastSelectedText);
    } else {
        lastSelectedText = '';
        if (translateSelectionButton) translateSelectionButton.disabled = true;
    }

    if (selectedAnnotationType === 'note' || selectedAnnotationType === 'erase') {
        return;
    }

    const pageNum = parseInt(pageWrapper.getAttribute('data-page-number'));
    const page = await pdfDoc.getPage(pageNum);
    const scale = 1.5;
    const pageRect = pageWrapper.getBoundingClientRect();

    let newAnnotationsAdded = false;
    const rects = Array.from(range.getClientRects());
    if (rects.length === 0) return;

    rects.forEach(screenRect => {
        const x = (screenRect.left - pageRect.left) / scale;
        const y = (screenRect.top - pageRect.top) / scale;
        const width = screenRect.width / scale;
        const height = screenRect.height / scale;

        const annotationRect = { x, y, width, height };
        const newAnnotation = {
            id: generateUniqueId(),
            type: selectedAnnotationType,
            rect: annotationRect,
            color: selectedColor,
            text: selectedText,
            page: pageNum
        };

        if (!currentAnnotations[pageNum]) {
            currentAnnotations[pageNum] = [];
        }
        currentAnnotations[pageNum].push(newAnnotation);
        newAnnotationsAdded = true;
    });

    if (newAnnotationsAdded) {
        pushAnnotationState();
        if (originalPdfFile) {
            localStorage.setItem(`pdf_annotations_${originalPdfFile.name}`, JSON.stringify(currentAnnotations));
        }
        
        const canvas = pageWrapper.querySelector('.pdf-page-canvas');
        if (canvas) {
            drawAnnotationsOnPage(canvas, pageNum, scale);
        }
    }
}

async function handlePdfDoubleClick(event) {
    console.log('annotations.js: Double-click event on PDF viewer container fired.');
    if (!pdfDoc) return;

    const pageWrapper = event.target.closest('.pdf-page-wrapper');
    if (!pageWrapper) return;

    const pageNum = parseInt(pageWrapper.getAttribute('data-page-number'));
    const pageRect = pageWrapper.getBoundingClientRect();

    const clickX = event.clientX - pageRect.left;
    const clickY = event.clientY - pageRect.top;

    const scale = 1.5;
    const originalX = clickX / scale;
    const originalY = clickY / scale;

    let annotationsOnPage = currentAnnotations[pageNum] || [];
    let annotationRemoved = false;

    for (let i = annotationsOnPage.length - 1; i >= 0; i--) {
        const annotation = annotationsOnPage[i];
        const { x, y, width, height } = annotation.rect;

        if (originalX >= x && originalX <= (x + width) &&
            originalY >= y && originalY <= (y + height)) {
            if (annotation.type === 'note' && selectedAnnotationType !== 'erase') {
                noteTextArea.value = annotation.noteContent || '';
                addNoteModal.classList.remove('hidden');
                addNoteModal.dataset.editingAnnotationId = annotation.id;
                addNoteModal.dataset.editingAnnotationPage = pageNum;
                console.log('annotations.js: Editing existing note:', annotation.id);
                return;
            } else if (selectedAnnotationType === 'erase' || selectedAnnotationType === 'note') {
                annotationsOnPage.splice(i, 1);
                annotationRemoved = true;
                displayMessage('Marcação removida!', 'info');
                console.log('annotations.js: Annotation removed.');
                break;
            }
        }
    }

    if (annotationRemoved) {
        currentAnnotations[pageNum] = annotationsOnPage;
        pushAnnotationState();
        if (originalPdfFile) {
            localStorage.setItem(`pdf_annotations_${originalPdfFile.name}`, JSON.stringify(currentAnnotations));
        }

        const canvas = pageWrapper.querySelector('.pdf-page-canvas');
        if (canvas) {
            drawAnnotationsOnPage(canvas, pageNum, scale);
        }
    } else if (selectedAnnotationType === 'note') {
        notePosition = { x: originalX, y: originalY, pageNum: pageNum };
        noteTextArea.value = '';
        addNoteModal.classList.remove('hidden');
        delete addNoteModal.dataset.editingAnnotationId;
        console.log('annotations.js: Opening note modal for new note.');
    }
}

async function handleSaveNote() {
    const noteContent = noteTextArea.value.trim();
    if (!noteContent) {
        displayMessage('A nota não pode estar vazia.', 'error');
        return;
    }

    const editingAnnotationId = addNoteModal.dataset.editingAnnotationId;
    const editingAnnotationPage = parseInt(addNoteModal.dataset.editingAnnotationPage);

    let pageToRender = null;

    if (editingAnnotationId && editingAnnotationPage) {
        const annotationsOnPage = currentAnnotations[editingAnnotationPage] || [];
        const annotationToEdit = annotationsOnPage.find(ann => ann.id === editingAnnotationId);
        if (annotationToEdit) {
            annotationToEdit.noteContent = noteContent;
            displayMessage('Nota atualizada com sucesso!', 'success');
            console.log('annotations.js: Note updated:', editingAnnotationId);
            pageToRender = editingAnnotationPage;
        }
    } else if (notePosition) {
        const { x, y, pageNum } = notePosition;
        const newNote = {
            id: generateUniqueId(),
            type: 'note',
            rect: { x, y, width: 10, height: 10 },
            color: '#FFA500',
            noteContent: noteContent,
            page: pageNum
        };

        if (!currentAnnotations[pageNum]) {
            currentAnnotations[pageNum] = [];
        }
        currentAnnotations[pageNum].push(newNote);
        displayMessage('Nota adicionada!', 'success');
        console.log('annotations.js: New note added.');
        pageToRender = pageNum;
    } else {
        displayMessage('Erro: Posição da nota não definida.', 'error');
        return;
    }

    pushAnnotationState();
    if (originalPdfFile) {
        localStorage.setItem(`pdf_annotations_${originalPdfFile.name}`, JSON.stringify(currentAnnotations));
    }
    
    if (pageToRender) {
        const pageWrapper = document.querySelector(`.pdf-page-wrapper[data-page-number="${pageToRender}"]`);
        if (pageWrapper) {
            const canvas = pageWrapper.querySelector('.pdf-page-canvas');
            const scale = 1.5;
            if (canvas) {
                drawAnnotationsOnPage(canvas, pageToRender, scale);
            }
        }
    }

    addNoteModal.classList.add('hidden');
    notePosition = null;
    delete addNoteModal.dataset.editingAnnotationId;
    delete addNoteModal.dataset.editingAnnotationPage;
}

async function undoLastAnnotation() {
    if (annotationHistory.length > 1) {
        annotationHistory.pop();
        currentAnnotations = JSON.parse(JSON.stringify(annotationHistory[annotationHistory.length - 1]));

        if (originalPdfFile) {
            localStorage.setItem(`pdf_annotations_${originalPdfFile.name}`, JSON.stringify(currentAnnotations));
        }

        pdfViewerContainer.innerHTML = '';
        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
            await renderPage(pageNum);
        }
        displayMessage('Última marcação desfeita.', 'info');
        console.log('annotations.js: Undo performed. History size:', annotationHistory.length);
    } else {
        displayMessage('Não há mais ações para desfazer.', 'info');
        console.log('annotations.js: No more history states to undo.');
    }
    updateUndoButtonState();
    updateAnnotationsPanel();
}

function updateUndoButtonState() {
    if(undoHighlightButton) {
      undoHighlightButton.disabled = annotationHistory.length <= 1;
    }
}

function updateAnnotationsPanel() {
    if(!annotationsList) return;
    annotationsList.innerHTML = '';

    let hasAnnotations = false;
    for (const pageNum in currentAnnotations) {
        currentAnnotations[pageNum].forEach(annotation => {
            hasAnnotations = true;
            const annotationItem = document.createElement('div');
            annotationItem.className = 'annotation-item';
            annotationItem.dataset.id = annotation.id;
            annotationItem.dataset.page = pageNum;

            let typeLabel = '';
            let snippetText = annotation.text || '';

            switch (annotation.type) {
                case 'highlight':
                    typeLabel = 'Realce';
                    break;
                case 'underline':
                    typeLabel = 'Sublinhado';
                    break;
                case 'strikethrough':
                    typeLabel = 'Tachado';
                    break;
                case 'note':
                    typeLabel = 'Nota';
                    snippetText = annotation.noteContent || 'Nenhuma nota.';
                    break;
            }

            annotationItem.innerHTML = `
                <div class="flex items-center mb-1">
                    <span class="annotation-type text-blue-700">${typeLabel}:</span>
                    <span class="text-snippet">${snippetText}</span>
                </div>
                <div class="page-info">Página ${pageNum}</div>
            `;
            annotationsList.appendChild(annotationItem);

            annotationItem.addEventListener('click', () => {
                const targetPageWrapper = document.querySelector(`.pdf-page-wrapper[data-page-number="${pageNum}"]`);
                if (targetPageWrapper) {
                    targetPageWrapper.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            });
        });
    }

    if (!hasAnnotations) {
        annotationsList.innerHTML = '<p class="text-gray-500 text-sm">Nenhuma marcação ou nota adicionada ainda.</p>';
    }
}