const GEMINI_API_KEY = 'AIzaSyCXBL9fYvjR7hscPJrGdDeknyhCwnHfdN4'; 

// Resumir seleção atual
async function summarizeSelection() {
    if (!lastSelectedText) {
        displayMessage('Nenhum texto selecionado para resumir.', 'error');
        return;
    }
    showLoading(true);
    displayMessage('Gerando resumo...', 'info');

    try {
        const summary = await callGeminiAPI(`Resuma o seguinte texto em português em no máximo 150 palavras: "${lastSelectedText}"`);
        showLlmModal('Resumo da Seleção', summary);
        displayMessage('Resumo gerado com sucesso!', 'success');
    } catch (error) {
        console.error('Erro ao resumir seleção:', error);
        displayMessage('Erro ao resumir. Verifique sua chave de API ou conexão.', 'error');
    } finally {
        showLoading(false);
    }
}

// Traduzir seleção atual
async function translateSelection() {
    if (!lastSelectedText) {
        displayMessage('Nenhum texto selecionado para traduzir.', 'error');
        return;
    }
    showLoading(true);
    displayMessage('Traduzindo seleção...', 'info');

    try {
        const translation = await callGeminiAPI(`Traduza o seguinte texto para o português: "${lastSelectedText}"`);
        showLlmModal('Tradução da Seleção', translation);
        displayMessage('Tradução realizada com sucesso!', 'success');
    } catch (error) {
        console.error('Erro ao traduzir seleção:', error);
        displayMessage('Erro ao traduzir. Verifique sua chave de API ou conexão.', 'error');
    } finally {
        showLoading(false);
    }
}

// Resumir todas as marcações highlight
async function summarizeAllHighlights() {
    let allHighlightsText = '';
    for (const pageNum in currentAnnotations) {
        const highlights = currentAnnotations[pageNum].filter(ann => ann.type === 'highlight' && ann.text);
        highlights.forEach(h => {
            allHighlightsText += h.text + '\n';
        });
    }

    if (!allHighlightsText.trim()) {
        displayMessage('Nenhuma marcação encontrada para resumir.', 'error');
        return;
    }

    showLoading(true);
    displayMessage('Gerando resumo das marcações...', 'info');

    try {
        const summary = await callGeminiAPI(`Resuma as seguintes anotações em português, agrupando ideias semelhantes, em até 250 palavras:\n\n${allHighlightsText}`);
        showLlmModal('Resumo das Marcações', summary);
        displayMessage('Resumo das marcações gerado com sucesso!', 'success');
    } catch (error) {
        console.error('Erro ao resumir marcações:', error);
        displayMessage('Erro ao resumir marcações. Verifique a conexão ou chave da API.', 'error');
    } finally {
        showLoading(false);
    }
}

// Função utilitária para chamada à API Gemini
async function callGeminiAPI(promptText) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${GEMINI_API_KEY}`;
    const requestBody = {
        contents: [
            {
                parts: [
                    {
                        text: promptText
                    }
                ]
            }
        ]
    };

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
        throw new Error(`Erro da API: ${response.statusText}`);
    }

    const data = await response.json();
    return data.candidates[0].content.parts[0].text;
}