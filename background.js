// URL вашего Cloudflare Worker (замените на свой)
const WORKER_URL = 'https://moodai-backend.hidokun63.workers.dev';

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "analyzeQuestion") {
    handleQuestion(request.questionData, sendResponse);
    return true; // асинхронный ответ
  }
});

async function handleQuestion(questionData, sendResponse) {
  try {
    const prompt = buildPrompt(questionData);

    const response = await fetch(WORKER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prompt: prompt })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Worker error: ${response.status} ${errorText}`);
    }

    const data = await response.json();
    sendResponse({ success: true, answer: data.answer });
  } catch (err) {
    console.error('Ошибка при вызове Cloudflare Worker:', err);
    sendResponse({ error: `Ошибка бэкенда: ${err.message}` });
  }
}

function buildPrompt(q) {
  if (q.type === 'text') {
    return `Вопрос: ${q.text}\nОтветь максимально коротко и точно: одним словом, числом или короткой фразой (до 5 слов). Не используй кавычки. Не ставь точку в конце. Не добавляй пояснений. Только ответ.`;
  }
  const optionsText = q.options.map((opt, i) => `${String.fromCharCode(65 + i)}. ${opt}`).join('\n');
  let instruction = '';
  if (q.isMultiple) {
    instruction = 'Вопрос предполагает несколько правильных ответов. Перечисли буквы через запятую, например: A, C, D. НЕ пиши текст вариантов, только буквы.';
  } else {
    instruction = 'Выбери ТОЛЬКО ОДИН правильный вариант. Ответь ТОЛЬКО буквой (например, B). НЕ пиши текст ответа, НЕ перечисляй несколько букв. Только одна буква.';
  }
  return `Вопрос: ${q.text}\nВарианты:\n${optionsText}\n${instruction}`;
}