const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const CREATOR_CODE = "66880354";
const STORAGE_KEYS = {
  settings: "omnexis-settings",
  conversations: "omnexis-conversations",
  activeConversation: "omnexis-active-conversation",
  creator: "omnexis-creator-mode",
  instructions: "omnexis-creator-instructions",
  research: "omnexis-research"
};
const DEFAULT_SETTINGS = {
  userName: "Amigo",
  assistantStyle: "balanced",
  geminiApiKey: "",
  geminiModel: "gemini-3.5-flash-lite",
  memoryEnabled: true
};
const TOOL_PROMPTS = {
  summarize: "Resume el siguiente texto con precisión. Conserva las ideas importantes y adapta la longitud al contenido:\n\n",
  rewrite: "Mejora este texto manteniendo su intención. Corrige claridad, gramática y fluidez, sin inventar datos:\n\n",
  ideas: "Ayúdame a explorar ideas originales y prácticas sobre este tema. Incluye distintos enfoques y una recomendación para empezar:\n\n",
  explain: "Explícame este tema con claridad, paso a paso y con un ejemplo sencillo. Si falta contexto, indícalo:\n\n",
  translate: "Traduce el siguiente texto al inglés natural. Conserva el tono y el significado:\n\n"
};

function readStorage(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch {
    return fallback;
  }
}

function escapeHTML(value) {
  const element = document.createElement("div");
  element.textContent = String(value ?? "");
  return element.innerHTML;
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const oldSettings = readStorage("lumen-settings", {});
let settings = {
  ...DEFAULT_SETTINGS,
  geminiApiKey: oldSettings.geminiApiKey || "",
  ...readStorage(STORAGE_KEYS.settings, {})
};
if (settings.geminiModel !== "gemini-3.5-flash-lite") {
  settings.geminiModel = "gemini-3.5-flash-lite";
  localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
}
let conversations = settings.memoryEnabled
  ? readStorage(STORAGE_KEYS.conversations, []).filter((item) => item && Array.isArray(item.messages))
  : [];
let researchNotes = readStorage(STORAGE_KEYS.research, []);
let creatorMode = localStorage.getItem(STORAGE_KEYS.creator) === "true";
let creatorInstructions = localStorage.getItem(STORAGE_KEYS.instructions) || "";
let isSending = false;
let currentAssistantRow = null;
let activeConversationId = settings.memoryEnabled
  ? localStorage.getItem(STORAGE_KEYS.activeConversation)
  : null;

if (!conversations.length) {
  conversations = [{ id: makeId(), title: "Nueva conversación", updatedAt: Date.now(), messages: [] }];
}
if (!conversations.some((item) => item.id === activeConversationId)) {
  activeConversationId = conversations[0].id;
}

function activeConversation() {
  return conversations.find((item) => item.id === activeConversationId) || conversations[0];
}

function persistConversations() {
  if (!settings.memoryEnabled) return;
  localStorage.setItem(STORAGE_KEYS.conversations, JSON.stringify(conversations));
  localStorage.setItem(STORAGE_KEYS.activeConversation, activeConversationId);
}

function setCreatorMode(enabled) {
  creatorMode = enabled;
  localStorage.setItem(STORAGE_KEYS.creator, String(enabled));
  $("#creatorTools").hidden = !enabled;
  $("#creatorBadge").hidden = !enabled;
  $("#profileButton").textContent = enabled ? "C" : "O";
  $("#profileButton").title = enabled ? "Modo creador activado" : "Perfil OMNEXIS";
}

function renderMessages() {
  const messages = $("#messages");
  messages.replaceChildren();
  for (const message of activeConversation().messages) {
    messages.appendChild(createMessageElement(message));
  }
  $("#welcome").hidden = activeConversation().messages.length > 0;
  scrollToBottom();
}

function createMessageElement(message) {
  const row = document.createElement("article");
  row.className = `message ${message.role === "user" ? "user" : "assistant"}${message.error ? " error" : ""}`;
  if (message.role === "assistant") {
    row.innerHTML = `<div class="assistant-mark"><img src="./assets/omnexis-icon.svg" alt="" /></div><div class="message-body"><div class="message-label"><strong>OMNEXIS</strong><span>${creatorMode && message.asCreator ? "· Creador" : ""}</span></div><div class="message-text">${escapeHTML(message.text)}</div><div class="message-actions"><button type="button" data-copy>Copiar</button></div></div>`;
    $("[data-copy]", row).addEventListener("click", async (event) => {
      try {
        await navigator.clipboard.writeText(message.text);
        event.currentTarget.textContent = "Copiado";
      } catch {
        event.currentTarget.textContent = "No disponible";
      }
    });
  } else {
    row.innerHTML = `<div class="message-body"><div class="message-label"><strong>${escapeHTML(settings.userName)}</strong></div><div class="message-text">${escapeHTML(message.text)}</div></div>`;
  }
  return row;
}

function addMessage(role, text, options = {}) {
  const message = {
    role,
    text,
    asCreator: creatorMode,
    ...(options.error ? { error: true } : {})
  };
  activeConversation().messages.push(message);
  if (role === "user" && activeConversation().messages.filter((item) => item.role === "user").length === 1) {
    activeConversation().title = text.replace(/\s+/g, " ").slice(0, 38) || "Nueva conversación";
  }
  activeConversation().updatedAt = Date.now();
  persistConversations();
  $("#messages").appendChild(createMessageElement(message));
  $("#welcome").hidden = true;
  renderConversationList();
  scrollToBottom();
  return message;
}

function scrollToBottom() {
  const container = $("#conversationScroll");
  container.scrollTop = container.scrollHeight;
}

function renderConversationList() {
  $("#conversationList").innerHTML = conversations
    .slice()
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((item) => `<button class="conversation-item${item.id === activeConversationId ? " active" : ""}" type="button" data-id="${escapeHTML(item.id)}" title="${escapeHTML(item.title)}">${escapeHTML(item.title)}</button>`)
    .join("");
  $$(".conversation-item").forEach((button) => {
    button.addEventListener("click", () => {
      if (isSending) return;
      activeConversationId = button.dataset.id;
      persistConversations();
      renderConversationList();
      renderMessages();
      closeSidebar();
    });
  });
}

function startNewConversation() {
  if (isSending) return;
  const conversation = { id: makeId(), title: "Nueva conversación", updatedAt: Date.now(), messages: [] };
  conversations.unshift(conversation);
  conversations = conversations.slice(0, 50);
  activeConversationId = conversation.id;
  persistConversations();
  renderConversationList();
  renderMessages();
  $("#messageInput").focus();
  closeSidebar();
}

function renderMemory() {
  const messages = conversations.flatMap((item) => item.messages.map((message) => ({
    title: item.title,
    text: message.text,
    role: message.role,
    updatedAt: item.updatedAt
  }))).slice(-40).reverse();
  $("#memoryCount").textContent = String(messages.length);
  $("#savedList").innerHTML = messages.length
    ? messages.map((message) => `<article class="saved-item"><strong>${escapeHTML(message.title)} · ${message.role === "user" ? escapeHTML(settings.userName) : "OMNEXIS"}</strong><p>${escapeHTML(message.text.slice(0, 400))}</p></article>`).join("")
    : '<p class="empty-state">Todavía no hay conversaciones guardadas.</p>';
}

function newAssistantRow() {
  const row = document.createElement("article");
  row.className = "message assistant";
  row.innerHTML = `<div class="assistant-mark"><img src="./assets/omnexis-icon.svg" alt="" /></div><div class="message-body"><div class="message-label"><strong>OMNEXIS</strong><span class="thinking">Pensando…</span></div></div>`;
  $("#messages").appendChild(row);
  scrollToBottom();
  return row;
}

function buildSystemInstruction() {
  const style = {
    balanced: "equilibrada, clara, útil y natural",
    friendly: "cercana, amable y alentadora",
    professional: "profesional, precisa y directa",
    creative: "imaginativa, expresiva y original"
  }[settings.assistantStyle] || "clara, útil y natural";
  const history = activeConversation().messages
    .slice(-32)
    .map((message) => `${message.role === "user" ? settings.userName : "OMNEXIS"}: ${message.text}`)
    .join("\n");
  const references = researchNotes.slice(-10).map((note) => `- ${note.title}: ${note.text}`).join("\n");
  const creator = creatorMode
    ? `\n\nEl usuario activó el modo creador de OMNEXIS. Reconócelo como el Creador y dirígete a él con respeto y cercanía. Es un modo de personalización, no significa que debas afirmar cosas falsas sobre tu origen. Sigue ayudando con normalidad y usa las instrucciones particulares del creador si son seguras y pertinentes:\n${creatorInstructions || "(sin instrucciones adicionales)"}`
    : "";
  return `Eres OMNEXIS, un asistente de inteligencia artificial general. Responde en español, salvo que el usuario solicite otro idioma. Ayuda con preguntas, escritura, explicación, ideas, traducción, programación y planificación. Sé ${style}, sigue el contexto de la conversación y estructura la respuesta para que sea fácil de entender. Distingue los hechos de las suposiciones; si no sabes algo o no puedes verificar información actual, dilo con claridad. Nunca inventes fuentes ni afirmes haber realizado acciones que no hiciste. El nombre del usuario es ${settings.userName}.${creator}\n\nContexto previo de esta conversación:\n${history || "(conversación nueva)"}\n\nReferencias de investigación guardadas:\n${references || "(sin referencias añadidas)"}`;
}

async function requestGeminiReply() {
  const model = encodeURIComponent(settings.geminiModel);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(settings.geminiApiKey)}`;
  const contents = activeConversation().messages.slice(-34).map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.text }]
  }));
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: buildSystemInstruction() }] },
      contents,
      generationConfig: { temperature: 0.75, maxOutputTokens: 1800 }
    })
  });
  const data = await response.json();
  if (!response.ok) {
    const error = data.error?.message || `Error HTTP ${response.status}`;
    if (/gemini-2\.5-flash|no longer available/i.test(error) && settings.geminiModel !== "gemini-3.5-flash-lite") {
      settings.geminiModel = "gemini-3.5-flash-lite";
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
      return requestGeminiReply();
    }
    if (/API_KEY_INVALID|invalid api key|API key not valid/i.test(error)) {
      throw new Error("La clave API no es válida. Revisa los ajustes e inténtalo otra vez.");
    }
    if (/quota|rate limit|429/i.test(error)) {
      throw new Error("Se alcanzó el límite temporal de Gemini. Espera un poco y vuelve a probar.");
    }
    throw new Error(`Gemini rechazó la solicitud: ${error}`);
  }
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
  if (!text) throw new Error("Gemini no devolvió una respuesta. Prueba otra vez.");
  return text;
}

function showError(message) {
  const row = document.createElement("article");
  row.className = "message assistant error";
  row.innerHTML = `<div class="assistant-mark"><img src="./assets/omnexis-icon.svg" alt="" /></div><div class="message-body"><div class="message-label"><strong>OMNEXIS</strong><span>Error</span></div><div class="message-text">${escapeHTML(message)}</div></div>`;
  $("#messages").appendChild(row);
  $("#welcome").hidden = true;
  scrollToBottom();
}

function showNotice(message) {
  const row = document.createElement("article");
  row.className = "message assistant";
  row.innerHTML = `<div class="assistant-mark"><img src="./assets/omnexis-icon.svg" alt="" /></div><div class="message-body"><div class="message-label"><strong>OMNEXIS</strong><span>Modo creador</span></div><div class="message-text">${escapeHTML(message)}</div></div>`;
  $("#messages").appendChild(row);
  $("#welcome").hidden = true;
  scrollToBottom();
}

async function sendMessage(text) {
  if (!text || isSending) return;
  if (text.trim() === CREATOR_CODE) {
    setCreatorMode(true);
    $("#messageInput").value = "";
    showNotice("Modo creador activado. Ahora te reconozco como Creador de OMNEXIS. Se han desbloqueado la personalización del asistente y la exportación de conversaciones.");
    return;
  }
  if (text.trim().toLowerCase() === "/creador off") {
    setCreatorMode(false);
    $("#messageInput").value = "";
    showNotice("Modo creador desactivado.");
    return;
  }
  if (!settings.geminiApiKey) {
    $("#settingsDialog").showModal();
    $("#geminiApiKey").focus();
    return;
  }

  isSending = true;
  $("#sendButton").disabled = true;
  $$(".tool-nav button, .quick-grid button, .new-chat").forEach((button) => { button.disabled = true; });
  $("#welcome").hidden = true;
  const userMessage = addMessage("user", text);
  $("#messageInput").value = "";
  $("#messageInput").style.height = "";
  const pending = newAssistantRow();
  try {
    const answer = await requestGeminiReply();
    pending.remove();
    addMessage("assistant", answer);
  } catch (error) {
    pending.remove();
    activeConversation().messages = activeConversation().messages.filter((message) => message !== userMessage);
    persistConversations();
    const lastRow = $("#messages .message.user:last-of-type");
    lastRow?.remove();
    $("#messageInput").value = text;
    $("#messageInput").focus();
    showError(error.message || "No se pudo conectar con Gemini.");
  } finally {
    isSending = false;
    $("#sendButton").disabled = false;
    $$(".tool-nav button, .quick-grid button, .new-chat").forEach((button) => { button.disabled = false; });
  }
}

function openSettings() {
  $("#userName").value = settings.userName;
  $("#assistantStyle").value = settings.assistantStyle;
  $("#geminiApiKey").value = settings.geminiApiKey;
  $("#geminiModel").value = settings.geminiModel;
  $("#memoryToggle").checked = settings.memoryEnabled;
  $("#settingsDialog").showModal();
}

function closeSidebar() {
  $("#sidebar").classList.remove("open");
  $("#sidebarOverlay").classList.remove("visible");
}

function downloadText(filename, content, type = "text/plain") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

$("#sendButton").addEventListener("click", () => sendMessage($("#messageInput").value.trim()));
$("#messageInput").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage($("#messageInput").value.trim());
  }
});
$("#messageInput").addEventListener("input", () => {
  const input = $("#messageInput");
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 150)}px`;
});

$$("[data-tool]").forEach((button) => {
  button.addEventListener("click", () => {
    if (isSending) return;
    const prompt = TOOL_PROMPTS[button.dataset.tool];
    if (!prompt) return;
    $("#messageInput").value = prompt;
    $("#messageInput").focus();
    $("#messageInput").dispatchEvent(new Event("input"));
    closeSidebar();
    if (window.innerWidth <= 680) $("#conversationScroll").scrollTop = $("#conversationScroll").scrollHeight;
  });
});

$("#newChat").addEventListener("click", startNewConversation);
$("#settingsButton").addEventListener("click", openSettings);
$("#mobileSettingsButton").addEventListener("click", openSettings);
$("#saveSettings").addEventListener("click", () => {
  const wasMemoryEnabled = settings.memoryEnabled;
  settings = {
    userName: $("#userName").value.trim() || "Amigo",
    assistantStyle: $("#assistantStyle").value,
    geminiApiKey: $("#geminiApiKey").value.trim(),
    geminiModel: $("#geminiModel").value,
    memoryEnabled: $("#memoryToggle").checked
  };
  if (!settings.memoryEnabled) {
    localStorage.removeItem(STORAGE_KEYS.conversations);
    localStorage.removeItem(STORAGE_KEYS.activeConversation);
    conversations = [{ id: makeId(), title: "Nueva conversación", updatedAt: Date.now(), messages: [] }];
    activeConversationId = conversations[0].id;
  } else if (!wasMemoryEnabled) {
    persistConversations();
  }
  localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  renderConversationList();
  renderMessages();
  $("#settingsDialog").close();
});

$("#mobileMenu").addEventListener("click", () => {
  $("#sidebar").classList.add("open");
  $("#sidebarOverlay").classList.add("visible");
});
$("#sidebarOverlay").addEventListener("click", closeSidebar);
$("#memoryButton").addEventListener("click", () => {
  renderMemory();
  $("#memoryDialog").showModal();
  closeSidebar();
});
$("#closeMemory").addEventListener("click", () => $("#memoryDialog").close());
$("#clearMemory").addEventListener("click", () => {
  conversations = [{ id: makeId(), title: "Nueva conversación", updatedAt: Date.now(), messages: [] }];
  activeConversationId = conversations[0].id;
  persistConversations();
  renderConversationList();
  renderMessages();
  renderMemory();
});

$("#profileButton").addEventListener("click", () => {
  if (creatorMode) {
    $("#creatorTools").hidden = !$("#creatorTools").hidden;
    return;
  }
  $("#messageInput").focus();
});
$("#customizeAssistant").addEventListener("click", () => {
  $("#creatorInstructions").value = creatorInstructions;
  $("#creatorDialog").showModal();
});
$("#saveCreatorInstructions").addEventListener("click", () => {
  creatorInstructions = $("#creatorInstructions").value.trim();
  localStorage.setItem(STORAGE_KEYS.instructions, creatorInstructions);
  $("#creatorDialog").close();
});
$("#exportChat").addEventListener("click", () => {
  const conversation = activeConversation();
  const content = conversation.messages.map((message) =>
    `${message.role === "user" ? settings.userName : "OMNEXIS"}:\n${message.text}`
  ).join("\n\n");
  downloadText(`${conversation.title.replace(/[^a-z0-9-]/gi, "-").slice(0, 32) || "conversacion"}.txt`, content);
});
$("#disableCreator").addEventListener("click", () => setCreatorMode(false));

$("#researchButton").addEventListener("click", () => $("#researchDialog").showModal());
$("#researchSubmit").addEventListener("click", async () => {
  const query = $("#researchInput").value.trim();
  if (!query) return;
  const results = $("#researchResults");
  results.innerHTML = '<p class="empty-state">Buscando información…</p>';
  try {
    const url = `https://es.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=4&prop=extracts&exintro=1&explaintext=1&format=json&origin=*`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const pages = data.query?.pages ? Object.values(data.query.pages) : [];
    if (!pages.length) {
      results.innerHTML = '<p class="empty-state">No encontramos resultados. Prueba con otros términos.</p>';
      return;
    }
    results.innerHTML = pages.map((page, index) => `<article class="research-result"><strong>${escapeHTML(page.title)}</strong><p>${escapeHTML((page.extract || "").slice(0, 250))}${page.extract?.length > 250 ? "…" : ""}</p><button type="button" data-page="${index}">Guardar como contexto</button></article>`).join("");
    $$(".research-result button", results).forEach((button) => {
      button.addEventListener("click", () => {
        const page = pages[Number(button.dataset.page)];
        researchNotes.push({ title: page.title, text: (page.extract || "").slice(0, 500) });
        researchNotes = researchNotes.slice(-20);
        localStorage.setItem(STORAGE_KEYS.research, JSON.stringify(researchNotes));
        $("#messageInput").value = `Usa esta referencia si es útil: ${page.title}`;
        $("#researchDialog").close();
        $("#messageInput").focus();
      });
    });
  } catch {
    results.innerHTML = '<p class="empty-state">No se pudo consultar Wikipedia. Comprueba tu conexión e inténtalo otra vez.</p>';
  }
});

$("#researchInput").addEventListener("keydown", (event) => {
  if (event.key === "Enter") { event.preventDefault(); $("#researchSubmit").click(); }
});

$("#creatorTools").hidden = !creatorMode;
$("#creatorBadge").hidden = !creatorMode;
$("#profileButton").textContent = creatorMode ? "C" : "O";
renderConversationList();
renderMessages();
