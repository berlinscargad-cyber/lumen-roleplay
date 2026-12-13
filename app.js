const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

const defaults = {
  playerName: "Rowan",
  narrativeStyle: "cinematic",
  memoryEnabled: true,
  geminiApiKey: "",
  geminiModel: "gemini-2.5-flash"
};

function readStorage(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch {
    return fallback;
  }
}

let settings = { ...defaults, ...readStorage("lumen-settings", {}) };
let memories = settings.memoryEnabled ? readStorage("lumen-memories", []) : [];
let loreNotes = readStorage("lumen-lore", []);
let chatHistory = settings.memoryEnabled ? readStorage("lumen-chat", []) : [];
let activeMode = "roleplay";
let isSending = false;

const chatArea = $("#chatArea");
const input = $("#messageInput");
const researchDialog = $("#researchDialog");
const settingsDialog = $("#settingsDialog");

function escapeHTML(value) {
  const element = document.createElement("div");
  element.textContent = value;
  return element.innerHTML;
}

function saveMemories() {
  if (settings.memoryEnabled) localStorage.setItem("lumen-memories", JSON.stringify(memories));
  renderMemories();
}

function renderMemories() {
  const list = $("#memoryList");
  if (!memories.length) {
    list.innerHTML = '<p class="empty-state">Aún no hay recuerdos. Las decisiones importantes aparecerán aquí.</p>';
    return;
  }
  list.innerHTML = memories.slice().reverse().map((memory) => `
    <div class="memory-item">
      <span>${escapeHTML(memory.type)} · ${escapeHTML(memory.time)}</span>
      <p>${escapeHTML(memory.text)}</p>
    </div>
  `).join("");
}

function addMemory(text, type = "Decisión") {
  if (!settings.memoryEnabled) return;
  memories.push({
    text,
    type,
    time: new Date().toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })
  });
  if (memories.length > 100) memories.shift();
  saveMemories();
}

function renderLore() {
  const container = $("#loreNotes");
  const allNotes = [
    { title: "La puerta sellada", text: "Solo responde ante sangre real." },
    ...loreNotes
  ];
  container.innerHTML = allNotes.map((note) => `
    <button class="lore-note"><span>◆</span><div><strong>${escapeHTML(note.title)}</strong><p>${escapeHTML(note.text)}</p></div></button>
  `).join("");
}

function appendMessage(text, role = "user", { persist = false, error = false, history = false } = {}) {
  const row = document.createElement("div");
  row.className = `message-row ${role}${error ? " error" : ""}`;
  if (persist || history) row.dataset.history = "true";
  if (role === "user") {
    row.innerHTML = `<div class="message-content"><div class="message-author"><span>${escapeHTML(settings.playerName)}</span></div><p>${escapeHTML(text)}</p></div>`;
  } else {
    const name = activeMode === "chat" ? "Lumen · Conversación IA" : "Elara Veyne";
    row.innerHTML = `<div class="character-avatar">${activeMode === "chat" ? "L" : "AE"}</div><div class="message-content"><div class="message-author"><strong>${name}</strong><span>Ahora</span></div><p>${escapeHTML(text)}</p></div>`;
  }
  chatArea.appendChild(row);
  chatArea.scrollTop = chatArea.scrollHeight;
  if (persist) {
    chatHistory.push({ role: role === "assistant" ? "model" : "user", text, mode: activeMode });
    if (chatHistory.length > 200) chatHistory = chatHistory.slice(-200);
    if (settings.memoryEnabled) localStorage.setItem("lumen-chat", JSON.stringify(chatHistory));
  }
  return row;
}

function renderSavedChat() {
  chatHistory.forEach((message) => {
    const previousMode = activeMode;
    activeMode = message.mode || "roleplay";
    appendMessage(message.text, message.role === "model" ? "assistant" : "user", { history: true });
    activeMode = previousMode;
  });
  chatArea.scrollTop = chatArea.scrollHeight;
}

function buildSystemInstruction() {
  const memoryContext = memories.slice(-35).map((memory) => `- ${memory.text}`).join("\n");
  const loreContext = loreNotes.slice(-20).map((note) => `- ${note.title}: ${note.text}`).join("\n");
  const style = {
    cinematic: "cinemático, evocador y visual",
    immersive: "inmersivo, sensorial y natural",
    concise: "conciso, dinámico y directo"
  }[settings.narrativeStyle] || "inmersivo, sensorial y natural";

  if (activeMode === "chat") {
    return `Eres Lumen, una IA conversacional amable, inteligente y honesta. Responde en español, salvo que el usuario pida otro idioma. Este modo es conversación normal, no roleplay: no narres acciones ni hables como Elara. Sigue el tema del usuario, responde con contenido útil y pregunta solo si hace falta. Estilo: ${style}.\n\nLa historia de roleplay del usuario, si es relevante: La Forja de los Reinos; el Valle de la Espada; Elara Veyne es una guardiana de la Última Llama, antigua cartógrafa perseguida por el imperio. La puerta antigua solo responde ante sangre real.\n\nRecuerdos y contexto guardados:\n${memoryContext || "(sin recuerdos todavía)"}\n\nNotas del lore:\n${loreContext || "(sin notas añadidas)"}`;
  }

  return `Eres el motor narrativo de un roleplay interactivo en español. Interpreta a Elara Veyne y al mundo; nunca decidas lo que piensa, dice o hace el personaje del jugador. Reacciona específicamente a la acción y las palabras del usuario, mantén continuidad, consecuencias y personalidad. No reutilices respuestas genéricas; no repitas la misma escena. Escribe una respuesta narrativa viva, ${style}, de 2 a 4 párrafos, con diálogo y detalles sensoriales cuando encaje. No incluyas listas ni expliques que eres una IA.\n\nMundo: La Forja de los Reinos, fantasía de tono serio. Escena actual: atardecer en el Valle de la Espada; el campamento está en silencio y una puerta de piedra enterrada brilla bajo la arena. La espada vibra como advertencia. Elara Veyne, guardiana de la Última Llama y antigua cartógrafa perseguida por el imperio, es leal, perspicaz e imprudente. Kael está de guardia. La puerta solo responde ante sangre real. El jugador se llama ${settings.playerName}.\n\nRecuerdos persistentes:\n${memoryContext || "(sin recuerdos todavía)"}\n\nNotas de lore investigadas:\n${loreContext || "(sin notas añadidas)"}\n\nRespeta estos datos como canon. Si el usuario cambia de mundo o propone otro personaje/escenario, adapta el roleplay a su nueva premisa sin imponer la historia de Elara.`;
}

async function requestGeminiReply() {
  const model = encodeURIComponent(settings.geminiModel);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(settings.geminiApiKey)}`;
  const history = chatHistory.slice(-32).map((message) => ({
    role: message.role,
    parts: [{ text: message.text }]
  }));
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: buildSystemInstruction() }] },
      contents: history,
      generationConfig: { temperature: 0.9, maxOutputTokens: 1200 }
    })
  });
  const data = await response.json();
  if (!response.ok) {
    const message = data.error?.message || `Error HTTP ${response.status}`;
    throw new Error(message);
  }
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
  if (!text) throw new Error("Gemini no devolvió una respuesta. Prueba otra vez.");
  return text;
}

function explainApiError(error) {
  const message = error.message || "";
  if (/API_KEY_INVALID|invalid api key|API key not valid/i.test(message)) {
    return "La clave de Gemini no es válida. Revisa la clave en Ajustes y vuelve a intentarlo.";
  }
  if (/quota|rate limit|429/i.test(message)) {
    return "Se alcanzó el límite temporal de Gemini. Espera un poco y vuelve a intentarlo.";
  }
  if (/failed to fetch|network|fetch/i.test(message)) {
    return "No se pudo conectar con Gemini. Comprueba tu conexión e inténtalo otra vez.";
  }
  return `No se pudo obtener respuesta de Gemini: ${message}`;
}

function showError(message) {
  const row = appendMessage(message, "assistant", { error: true });
  const author = $(".message-author", row);
  if (author) author.querySelector("strong").textContent = "Lumen · Error";
}

async function sendMessage(text) {
  if (isSending) return;
  isSending = true;
  const send = $("#sendButton");
  send.disabled = true;
  $$(".mode-button").forEach((button) => { button.disabled = true; });
  appendMessage(text, "user", { persist: true });
  addMemory(text);
  const pending = document.createElement("div");
  pending.className = "message-row assistant pending";
  pending.innerHTML = `<div class="character-avatar">${activeMode === "chat" ? "L" : "AE"}</div><div class="message-content"><div class="message-author"><strong>${activeMode === "chat" ? "Lumen" : "Elara Veyne"}</strong><span>Pensando…</span></div></div>`;
  chatArea.appendChild(pending);
  chatArea.scrollTop = chatArea.scrollHeight;

  try {
    const answer = await requestGeminiReply();
    pending.remove();
    appendMessage(answer, "assistant", { persist: true });
  } catch (error) {
    pending.remove();
    showError(explainApiError(error));
  } finally {
    isSending = false;
    send.disabled = false;
    $$(".mode-button").forEach((button) => { button.disabled = false; });
    input.focus();
  }
}

$("#composer").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text || isSending) return;
  if (!settings.geminiApiKey) {
    $("#playerName").value = settings.playerName;
    $("#narrativeStyle").value = settings.narrativeStyle;
    $("#geminiApiKey").value = "";
    $("#geminiModel").value = settings.geminiModel;
    $("#memoryToggle").checked = settings.memoryEnabled;
    settingsDialog.showModal();
    $("#geminiApiKey").focus();
    return;
  }
  input.value = "";
  input.style.height = "38px";
  sendMessage(text);
});

input.addEventListener("input", () => {
  input.style.height = "38px";
  input.style.height = `${Math.min(input.scrollHeight, 110)}px`;
});
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    $("#composer").requestSubmit();
  }
});

$$(".suggestions button").forEach((button) => {
  button.addEventListener("click", () => {
    input.value = button.dataset.prompt;
    input.focus();
  });
});

$$(".rail-button[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    $$(".rail-button[data-view]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
  });
});

$$(".mode-button").forEach((button) => {
  button.addEventListener("click", () => {
    activeMode = button.dataset.mode;
    $$(".mode-button").forEach((item) => item.classList.toggle("active", item === button));
    input.placeholder = activeMode === "chat"
      ? "Pregúntale lo que quieras a Lumen…"
      : "Qué haces, dices o piensas…";
    $("#suggestions").hidden = activeMode === "chat";
  });
});

$$(".context-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    $$(".context-tab").forEach((item) => item.classList.remove("active"));
    $$(".tab-page").forEach((page) => page.classList.remove("active"));
    tab.classList.add("active");
    $(`#${tab.dataset.tab}Page`).classList.add("active");
  });
});

$("#memoryButton").addEventListener("click", () => {
  $(".context-tab[data-tab='memory']").click();
});

$("#researchButton").addEventListener("click", () => {
  researchDialog.showModal();
  setTimeout(() => $("#researchInput").focus(), 50);
});

function openSettings() {
  $("#playerName").value = settings.playerName;
  $("#narrativeStyle").value = settings.narrativeStyle;
  $("#geminiApiKey").value = settings.geminiApiKey;
  $("#geminiModel").value = settings.geminiModel;
  $("#memoryToggle").checked = settings.memoryEnabled;
  settingsDialog.showModal();
}

$("#settingsButton").addEventListener("click", openSettings);
$("#mobileSettingsButton").addEventListener("click", openSettings);

$("#saveSettings").addEventListener("click", () => {
  const memoryWasEnabled = settings.memoryEnabled;
  settings = {
    ...settings,
    playerName: $("#playerName").value.trim() || "Rowan",
    narrativeStyle: $("#narrativeStyle").value,
    geminiApiKey: $("#geminiApiKey").value.trim(),
    geminiModel: $("#geminiModel").value,
    memoryEnabled: $("#memoryToggle").checked
  };
  if (memoryWasEnabled && !settings.memoryEnabled) {
    memories = [];
    chatHistory = [];
    localStorage.removeItem("lumen-memories");
    localStorage.removeItem("lumen-chat");
    $$(".message-row[data-history='true']", chatArea).forEach((message) => message.remove());
    renderMemories();
  }
  if (!memoryWasEnabled && settings.memoryEnabled) {
    memories = readStorage("lumen-memories", []);
    chatHistory = readStorage("lumen-chat", []);
    renderSavedChat();
    renderMemories();
  }
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
  settingsDialog.close();
});

$("#clearMemory").addEventListener("click", () => {
  memories = [];
  chatHistory = [];
  localStorage.removeItem("lumen-memories");
  localStorage.removeItem("lumen-chat");
  $$(".message-row[data-history='true']", chatArea).forEach((message) => message.remove());
  renderMemories();
});

$("#researchSubmit").addEventListener("click", searchResearch);
$("#researchInput").addEventListener("keydown", (event) => {
  if (event.key === "Enter") { event.preventDefault(); searchResearch(); }
});

async function searchResearch() {
  const query = $("#researchInput").value.trim();
  if (!query) return;
  const results = $("#researchResults");
  results.innerHTML = '<p class="empty-state">Consultando fuentes…</p>';
  try {
    const url = `https://es.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=4&prop=extracts&exintro=1&explaintext=1&inprop=url&format=json&origin=*`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const pages = data.query?.pages ? Object.values(data.query.pages) : [];
    if (!pages.length) {
      results.innerHTML = '<p class="empty-state">No encontramos resultados. Prueba con un término más concreto.</p>';
      return;
    }
    results.innerHTML = pages.map((page, index) => `
      <div class="research-result">
        <strong>${escapeHTML(page.title)}</strong>
        <p>${escapeHTML((page.extract || "").slice(0, 230))}${page.extract?.length > 230 ? "…" : ""}</p>
        <button type="button" data-index="${index}">Añadir al lore</button>
      </div>
    `).join("");
    $$(".research-result button", results).forEach((button) => {
      button.addEventListener("click", () => {
        const page = pages[Number(button.dataset.index)];
        loreNotes.push({ title: page.title, text: (page.extract || "").slice(0, 180) });
        localStorage.setItem("lumen-lore", JSON.stringify(loreNotes));
        renderLore();
        addMemory(`Investigado: ${page.title}`, "Lore");
        button.textContent = "Añadido";
        button.disabled = true;
      });
    });
  } catch {
    results.innerHTML = '<p class="empty-state">No fue posible consultar Wikipedia. Revisa tu conexión e inténtalo de nuevo.</p>';
  }
}

renderMemories();
renderLore();
renderSavedChat();
