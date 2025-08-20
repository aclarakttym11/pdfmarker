// pdfHandler.js
console.log('pdfHandler.js: Script de manipulação de PDF carregado.');

async function renderPdf(file) {
    console.log('pdfHandler.js: Starting renderPdf function.');
    showLoading(true);
    pdfViewerContainer.innerHTML = '';
    noPdfMessage.classList.add('hidden');

    if (currentCombinedPdfUrl) {
        URL.revokeObjectURL(currentCombinedPdfUrl);
        currentCombinedPdfUrl = null;
    }

    originalPdfFile = file;
    console.log('pdfHandler.js: Original PDF file stored:', originalPdfFile.name);

    const fileReader = new FileReader();
    fileReader.onload = async function() {
        console.log('pdfHandler.js: FileReader onload triggered.');
        const typedarray = new Uint8Array(this.result);
        try {
            console.log('pdfHandler.js: Attempting to get PDF document...');
            // Inicie o documento e aguarde a promessa para garantir que o worker esteja pronto
            const loadingTask = pdfjsLib.getDocument({ data: typedarray });
            pdfDoc = await loadingTask.promise;
            
            console.log('pdfHandler.js: PDF document loaded successfully. Number of pages:', pdfDoc.numPages);
            pdfFileName = file.name.replace('.pdf', '') + '_marcado.pdf';

            const storedAnnotations = localStorage.getItem(`pdf_annotations_${file.name}`);
            if (storedAnnotations) {
                currentAnnotations = JSON.parse(storedAnnotations);
                console.log('pdfHandler.js: Anotações carregadas do armazenamento local:', currentAnnotations);
            } else {
                currentAnnotations = {};
            }

            annotationHistory = [];
            pushAnnotationState();

            for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
                await renderPage(pageNum);
            }
            console.log('pdfHandler.js: PDF rendering complete.');
        } catch (error) {
            console.error('pdfHandler.js: Erro ao carregar ou renderizar PDF:', error);
            const errorMessage = 'Erro ao carregar o PDF. Certifique-se de que é um arquivo PDF válido.';
            displayMessage(errorMessage, 'error');
            noPdfMessage.classList.remove('hidden');
        } finally {
            console.log('pdfHandler.js: Finished PDF rendering process (finally block).');
            showLoading(false);
        }
    };
    fileReader.readAsArrayBuffer(file);
}

async function renderPage(pageNum) {
    console.log(`pdfHandler.js: Rendering page ${pageNum}.`);
    const page = await pdfDoc.getPage(pageNum);
    const scale = 1.5;
    const viewport = page.getViewport({ scale: scale });

    // Encontrar ou criar o elemento da página
    let pageWrapper = document.querySelector(`.pdf-page-wrapper[data-page-number="${pageNum}"]`);
    if (!pageWrapper) {
        pageWrapper = document.createElement('div');
        pageWrapper.className = 'pdf-page-wrapper mb-4 p-2 rounded-md';
        pageWrapper.style.width = `${viewport.width}px`;
        pageWrapper.setAttribute('data-page-number', pageNum);
        pdfViewerContainer.appendChild(pageWrapper);
    }
    
    // Limpar o conteúdo da página para re-renderizar
    pageWrapper.innerHTML = '';

    const canvas = document.createElement('canvas');
    canvas.className = 'pdf-page-canvas';
    const context = canvas.getContext('2d');
    canvas.height = viewport.height;
    canvas.width = viewport.width;

    pageWrapper.appendChild(canvas);

    const renderContext = {
        canvasContext: context,
        viewport: viewport
    };
    await page.render(renderContext).promise;

    const textContent = await page.getTextContent();
    const textLayerDiv = document.createElement('div');
    textLayerDiv.className = 'textLayer';
    pageWrapper.appendChild(textLayerDiv);
    
    pdfjsLib.renderTextLayer({
        textContent: textContent,
        container: textLayerDiv,
        viewport: viewport
    });
    
    drawAnnotationsOnPage(canvas, pageNum, scale);

    console.log(`pdfHandler.js: Page ${pageNum} rendered.`);
}

async function saveMarkedPdf() {
    if (!pdfDoc) {
        displayMessage('Nenhum PDF carregado para salvar.', 'error');
        return;
    }

    showLoading(true);
    try {
        const existingPdfBytes = await originalPdfFile.arrayBuffer();
        const pdfDocToModify = await PDFLib.PDFDocument.load(existingPdfBytes);
        const pages = pdfDocToModify.getPages();

        for (const pageNumStr in currentAnnotations) {
            const pageNum = parseInt(pageNumStr);
            const annotationsOnPage = currentAnnotations[pageNum];
            if (!annotationsOnPage || annotationsOnPage.length === 0) continue;

            const pdfPage = pages[pageNum - 1];
            const { width, height } = pdfPage.getSize();

            const pdfjsPage = await pdfDoc.getPage(pageNum);
            const pdfjsViewport = pdfjsPage.getViewport({ scale: 1 });

            annotationsOnPage.forEach(async annotation => {
                const pdfX = annotation.rect.x;
                const pdfY = pdfjsViewport.height - (annotation.rect.y + annotation.rect.height);
                const pdfWidth = annotation.rect.width;
                const pdfHeight = annotation.rect.height;

                if (annotation.type === 'highlight') {
                    const colorComponents = hexToRgb(annotation.color);
                    pdfPage.drawRectangle({
                        x: pdfX,
                        y: pdfY,
                        width: pdfWidth,
                        height: pdfHeight,
                        color: PDFLib.rgb(colorComponents.r / 255, colorComponents.g / 255, colorComponents.b / 255),
                        opacity: 0.5,
                        borderColor: PDFLib.rgb(0, 0, 0),
                        borderWidth: 0,
                    });
                } else if (annotation.type === 'underline') {
                    pdfPage.drawLine({
                        start: { x: pdfX, y: pdfY + annotation.rect.height - 2 },
                        end: { x: pdfX + pdfWidth, y: pdfY + annotation.rect.height - 2 },
                        thickness: 1.5,
                        color: PDFLib.rgb(0, 0, 0),
                    });
                } else if (annotation.type === 'strikethrough') {
                    pdfPage.drawLine({
                        start: { x: pdfX, y: pdfY + annotation.rect.height / 2 },
                        end: { x: pdfX + pdfWidth, y: pdfY + annotation.rect.height / 2 },
                        thickness: 1.5,
                        color: PDFLib.rgb(1, 0, 0),
                    });
                } else if (annotation.type === 'note' && annotation.noteContent) {
                    const font = await pdfDocToModify.embedFont(PDFLib.StandardFonts.Helvetica);
                    const noteText = annotation.noteContent;
                    const fontSize = 10;
                    const noteWidth = Math.min(font.widthOfTextAtSize(noteText, fontSize) + 10, 200);
                    const noteHeight = fontSize + 10;
                
                    pdfPage.drawRectangle({
                        x: pdfX,
                        y: pdfY,
                        width: noteWidth,
                        height: noteHeight,
                        color: PDFLib.rgb(1, 0.65, 0),
                        opacity: 0.5,
                    });
                
                    pdfPage.drawText(noteText, {
                        x: pdfX + 5,
                        y: pdfY + noteHeight - 5,
                        font: font,
                        size: fontSize,
                        color: PDFLib.rgb(0, 0, 0),
                    });
                }
            });
        }

        const pdfBytes = await pdfDocToModify.save();
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = pdfFileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        displayMessage('PDF salvo com sucesso!', 'success');
        console.log('PDF saved.');
    } catch (error) {
        console.error('Erro ao salvar PDF marcado:', error);
        displayMessage('Erro ao salvar PDF. Tente novamente.', 'error');
    } finally {
        showLoading(false);
    }
}

function hexToRgb(hex) {
    const bigint = parseInt(hex.slice(1), 16);
    const r = (bigint >> 16) & 255;
    const g = (bigint >> 8) & 255;
    const b = bigint & 255;
    return { r, g, b };
}

async function generateSelectionsPdf() {
    if (!pdfDoc) {
        displayMessage('Nenhum PDF carregado. Não é possível gerar um PDF de seleções.', 'error');
        return;
    }

    showLoading(true);
    try {
        const newPdfDoc = await PDFLib.PDFDocument.create();
        const existingPdfBytes = await originalPdfFile.arrayBuffer();
        const originalPdf = await PDFLib.PDFDocument.load(existingPdfBytes);

        let hasSelections = false;
        let combinedTextContent = '';

        for (const pageNumStr in currentAnnotations) {
            const pageNum = parseInt(pageNumStr);
            const annotationsOnPage = currentAnnotations[pageNum];
            if (annotationsOnPage && annotationsOnPage.length > 0) {
                hasSelections = true;

                combinedTextContent += `--- Página ${pageNum} ---\n\n`;
                annotationsOnPage.forEach(annotation => {
                    if (annotation.text) {
                        combinedTextContent += `Marcação: ${annotation.text}\n`;
                    }
                    if (annotation.noteContent) {
                        combinedTextContent += `Nota: ${annotation.noteContent}\n`;
                    }
                });
                combinedTextContent += '\n';
            }
        }

        if (hasSelections) {
            const page = newPdfDoc.addPage();
            const { width, height } = page.getSize();
            const font = await newPdfDoc.embedFont(PDFLib.StandardFonts.Helvetica);
            const textContentWithLineBreaks = combinedTextContent.split('\n');

            let y = height - 50;
            const fontSize = 12;
            const margin = 25;
            const lineHeight = fontSize + 5;

            textContentWithLineBreaks.forEach(line => {
                if (y < margin) {
                    y = height - 50;
                    let page = newPdfDoc.addPage();
                }
                page.drawText(line, {
                    x: margin,
                    y: y,
                    size: fontSize,
                    font: font,
                    color: PDFLib.rgb(0, 0, 0),
                });
                y -= lineHeight;
            });
        }

        const pdfBytes = await newPdfDoc.save();
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        showCombinedPdfPreview(blob);
        displayMessage('PDF de seleções gerado com sucesso!', 'success');

    } catch (error) {
        console.error('Erro ao gerar PDF de seleções:', error);
        displayMessage('Erro ao gerar PDF de seleções. Tente novamente.', 'error');
    } finally {
        showLoading(false);
    }
}