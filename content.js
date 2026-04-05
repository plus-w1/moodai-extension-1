function findQuizQuestions() {
  const questions = [];
  const questionDivs = document.querySelectorAll('.que');
  
  questionDivs.forEach((div, idx) => {
    const questionTextElem = div.querySelector('.qtext');
    const questionText = questionTextElem ? questionTextElem.innerText.trim() : 'Текст вопроса не найден';
    
    // Сначала ищем текстовые поля (открытые вопросы)
    const textFields = div.querySelectorAll(`
      input[type="text"],
      input[type="number"],
      input[type="email"],
      input[type="tel"],
      input[type="url"],
      input:not([type]),
      textarea
    `);
    
    const visibleTextFields = Array.from(textFields).filter(field => {
      if (field.hidden || field.disabled || field.readOnly) return false;
      if (field.closest('.answer')) return false;
      return true;
    });
    
    if (visibleTextFields.length > 0) {
      questions.push({
        element: div,
        text: questionText,
        type: 'text',
        inputField: visibleTextFields[0]
      });
      console.log(`✅ Вопрос ${idx+1} (открытый):`, questionText.substring(0, 50));
      return;
    }
    
    // Если нет текстовых полей – ищем вопрос с выбором
    const answerDivs = div.querySelectorAll('.answer');
    const radios = div.querySelectorAll('input[type="radio"]');
    const checkboxes = div.querySelectorAll('input[type="checkbox"]');
    
    if (answerDivs.length > 0 || radios.length > 0 || checkboxes.length > 0) {
      const options = [];
      if (answerDivs.length > 0) {
        answerDivs.forEach(answerDiv => {
          const optionText = answerDiv.innerText.trim();
          if (optionText) options.push(optionText);
        });
      } else {
        const allInputs = [...radios, ...checkboxes];
        allInputs.forEach(input => {
          let label = input.closest('label');
          if (!label && input.parentElement) label = input.parentElement.closest('label');
          if (label) {
            const labelText = label.innerText.trim();
            if (labelText) options.push(labelText);
          } else {
            const parent = input.parentElement;
            if (parent && parent.innerText) {
              const txt = parent.innerText.trim();
              if (txt) options.push(txt);
            }
          }
        });
      }
      
      const isMultiple = checkboxes.length > 0;
      if (questionText && options.length > 0) {
        questions.push({
          element: div,
          text: questionText,
          type: 'choice',
          options: options,
          isMultiple: isMultiple,
          inputs: checkboxes.length ? checkboxes : radios
        });
        console.log(`✅ Вопрос ${idx+1} (с выбором, ${isMultiple ? 'множественный' : 'одиночный'}):`, questionText.substring(0, 50));
      } else {
        console.warn(`⚠️ Вопрос ${idx+1} имеет radio/checkbox, но не найдены тексты вариантов.`);
        const anyInput = div.querySelector('input, textarea');
        if (anyInput && !anyInput.closest('.answer')) {
          console.log(`   → Пробуем как открытый`);
          questions.push({
            element: div,
            text: questionText,
            type: 'text',
            inputField: anyInput
          });
        }
      }
    }
  });
  
  return questions;
}

function addAIAssistantButton(question) {
  if (question.element.querySelector('.ai-assistant-btn')) return;
  
  const button = document.createElement('button');
  button.textContent = '+w';
  button.className = 'ai-assistant-btn';
  button.style.cssText = `
    margin-top: 8px;
    background: transparent;
    border: 1px solid #ccc;
    color: #666;
    padding: 2px 6px;
    border-radius: 12px;
    cursor: pointer;
    font-size: 11px;
    font-weight: normal;
    transition: all 0.2s ease;
    opacity: 0.7;
  `;
  
  button.addEventListener('mouseenter', () => {
    button.style.opacity = '1';
    button.style.borderColor = '#999';
    button.style.color = '#333';
  });
  button.addEventListener('mouseleave', () => {
    button.style.opacity = '0.7';
    button.style.borderColor = '#ccc';
    button.style.color = '#666';
  });
  
  button.addEventListener('click', async () => {
    button.textContent = '...';
    button.disabled = true;
    button.style.opacity = '0.5';
    
    const payload = {
      action: "analyzeQuestion",
      questionData: {
        text: question.text,
        type: question.type,
        options: question.options || [],
        isMultiple: question.isMultiple || false
      }
    };
    
    chrome.runtime.sendMessage(payload, (response) => {
      if (response.error) {
        showResult(question.element, `Ошибка: ${response.error}`, true);
      } else {
        const answer = response.answer;
        showResult(question.element, answer, false);
        applyAnswer(question, answer);
      }
      button.textContent = '+w';
      button.disabled = false;
      button.style.opacity = '0.7';
    });
  });
  
  const container = question.element.querySelector('.actions') ||
                    question.element.querySelector('.info') ||
                    question.element;
  container.appendChild(button);
}

function applyAnswer(question, answer) {
  if (question.type === 'text' && question.inputField) {
    let cleanAnswer = answer.trim();
    if ((cleanAnswer.startsWith('"') && cleanAnswer.endsWith('"')) ||
        (cleanAnswer.startsWith("'") && cleanAnswer.endsWith("'"))) {
      cleanAnswer = cleanAnswer.slice(1, -1);
    }
    if (cleanAnswer.endsWith('.') && !cleanAnswer.slice(0, -1).includes('.')) {
      cleanAnswer = cleanAnswer.slice(0, -1);
    }
    question.inputField.value = cleanAnswer;
    question.inputField.dispatchEvent(new Event('input', { bubbles: true }));
    question.inputField.dispatchEvent(new Event('change', { bubbles: true }));
    question.inputField.dispatchEvent(new Event('blur', { bubbles: true }));
    if (question.inputField.tagName === 'TEXTAREA') {
      question.inputField.dispatchEvent(new Event('keyup', { bubbles: true }));
    }
  }
  else if (question.type === 'choice' && question.inputs && question.inputs.length) {
    let selectedLetters = [];
    
    const letterMatches = answer.match(/\b[A-ZА-Я]\b/g);
    if (letterMatches && letterMatches.length > 0) {
      selectedLetters = letterMatches.map(l => l.toUpperCase());
    }
    
    if (selectedLetters.length === 0) {
      const numberMatches = answer.match(/\b[0-9]+\b/g);
      if (numberMatches && numberMatches.length > 0) {
        selectedLetters = numberMatches.map(n => {
          const idx = parseInt(n) - 1;
          if (idx >= 0 && idx < question.options.length) {
            return String.fromCharCode(65 + idx);
          }
          return null;
        }).filter(l => l !== null);
      }
    }
    
    if (selectedLetters.length === 0) {
      for (let i = 0; i < question.options.length; i++) {
        const optText = question.options[i].toLowerCase();
        const answerLower = answer.toLowerCase();
        if (answerLower === optText || (optText.includes(answerLower) && answerLower.length > 2)) {
          selectedLetters.push(String.fromCharCode(65 + i));
          break;
        }
      }
    }
    
    if (selectedLetters.length === 0) {
      const words = answer.toLowerCase().split(/[\s,;]+/);
      for (const word of words) {
        for (let i = 0; i < question.options.length; i++) {
          const optText = question.options[i].toLowerCase();
          if (word === optText || (optText.includes(word) && word.length > 2)) {
            selectedLetters.push(String.fromCharCode(65 + i));
            break;
          }
        }
      }
      selectedLetters = [...new Set(selectedLetters)];
    }
    
    if (!question.isMultiple && selectedLetters.length > 1) {
      console.warn('AI вернул несколько вариантов для одиночного вопроса, берём первый:', selectedLetters);
      selectedLetters = [selectedLetters[0]];
    }
    
    question.inputs.forEach((input, idx) => {
      const expectedLetter = String.fromCharCode(65 + idx);
      const shouldCheck = selectedLetters.includes(expectedLetter);
      if (shouldCheck) {
        input.checked = true;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        input.dispatchEvent(new Event('click', { bubbles: true }));
      } else if (!question.isMultiple) {
        input.checked = false;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
  }
}

function showResult(el, msg, isErr) {
  let div = el.querySelector('.ai-result');
  if (!div) {
    div = document.createElement('div');
    div.className = 'ai-result';
    el.appendChild(div);
  }
  div.textContent = msg;
  div.style.cssText = `
    margin-top: 6px;
    padding: 4px 8px;
    border-radius: 4px;
    background: rgba(0,0,0,0.03);
    color: #555;
    font-size: 11px;
    border-left: 2px solid ${isErr ? '#f44336' : '#4caf50'};
    font-family: monospace;
  `;
}

function createToggleButton() {
  if (document.querySelector('.moodai-toggle-btn')) return;

  const toggleBtn = document.createElement('button');
  toggleBtn.textContent = '⚡';
  toggleBtn.className = 'moodai-toggle-btn';
  toggleBtn.style.cssText = `
    position: fixed;
    bottom: 16px;
    right: 16px;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: rgba(0,0,0,0.3);
    border: none;
    color: white;
    font-size: 18px;
    cursor: pointer;
    z-index: 10000;
    backdrop-filter: blur(4px);
    transition: opacity 0.2s;
    opacity: 0.4;
  `;
  
  toggleBtn.addEventListener('mouseenter', () => toggleBtn.style.opacity = '0.8');
  toggleBtn.addEventListener('mouseleave', () => {
    if (!document.body.classList.contains('moodai-interface-hidden')) {
      toggleBtn.style.opacity = '0.4';
    } else {
      toggleBtn.style.opacity = '0.7';
    }
  });

  // Добавляем глобальное правило для скрытия интерфейса
  let style = document.getElementById('moodai-toggle-style');
  if (!style) {
    style = document.createElement('style');
    style.id = 'moodai-toggle-style';
    style.textContent = `
      body.moodai-interface-hidden .ai-assistant-btn,
      body.moodai-interface-hidden .ai-result {
        display: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  toggleBtn.addEventListener('click', () => {
    document.body.classList.toggle('moodai-interface-hidden');
    if (document.body.classList.contains('moodai-interface-hidden')) {
      toggleBtn.style.opacity = '0.7';
    } else {
      toggleBtn.style.opacity = '0.4';
    }
  });

  document.body.appendChild(toggleBtn);
}

function init() {
  findQuizQuestions().forEach(q => addAIAssistantButton(q));
  createToggleButton();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

new MutationObserver(() => {
  if (document.querySelector('.que') && !document.querySelector('.ai-assistant-btn')) {
    init();
  }
}).observe(document.body, { childList: true, subtree: true });