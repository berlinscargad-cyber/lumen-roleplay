const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

const defaults = {
  playerName: "Rowan",
  narrativeStyle: "cinematic",
  memoryEnabled: true
};

let settings = { ...defaults, ...JSON.parse(localStorage.getItem("lumen-settings") || "{}") };
let memories = JSON.parse(localStorage.getItem("lumen-memories") || "[]");
let loreNotes = JSON.parse(localStorage.getItem("lumen-lore") || "[]");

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
  if (memories.length > 40) memories.shift();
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

function buildResponse(message) {
  const lower = message.toLowerCase();
  let line = "";
  if (lower.includes("puerta") || lower.includes("marcas") || lower.includes("descifrar")) {
    line = "Las líneas grabadas responden a tu tacto. Son runas de una lengua antigua, pero su significado parece claro: «Nadie cruza sin nombrar lo que ha perdido».";
  } else if (lower.includes("elara") || lower.includes("preguntar")) {
    line = "Elara mira la puerta con una sombra de reconocimiento. —Este lugar aparece en el diario de mi madre —susurra—. Dice que el valle no fue enterrado por un ejército… sino por quienes escaparon.";
  } else if (lower.includes("observo") || lower.includes("campamento") || lower.includes("entorno")) {
    line = "Bajo la línea de las tiendas, una lámpara se apaga. Dos centinelas intercambian una mirada, pero el resto del campamento permanece inmóvil.";
  } else if (lower.includes("atacar") || lower.includes("amenaza") || lower.includes("permiso")) {
    line = "La puerta tiembla con tu desafío. Desde el interior, una voz grave pronuncia tu nombre antes de que puedas dar otro paso.";
  } else if (lower.includes("hola") || lower.includes("buen")) {
    line = "Elara inclina la cabeza hacia ti, aunque su atención sigue fija en la puerta. —Bien. Antes de que la noche nos alcance, necesito saber qué piensas hacer.";
  } else {
    line = "El viento cambia de dirección. Elara se vuelve hacia ti, leyendo en tu voz algo que ni tú has decidido todavía.";
  }

  const sceneAction = lower.includes("puerta")
    ? "El símbolo central se separa de la piedra. Por un instante, se abre un ojo negro en su interior."
    : "En el horizonte, una estrella solitaria atraviesa el cielo a plena luz del día.";

  return { line, sceneAction };
}

function appendMessage(text, role = "user") {
  const row = document.createElement("div");
  row.className = `message-row ${role}`;
  if (role === "user") {
    row.innerHTML = `<div class="message-content"><div class="message-author"><span>${escapeHTML(settings.playerName)}</span></div><p>${escapeHTML(text)}</p></div>`;
  } else {
    row.innerHTML = `<div class="character-avatar">AE</div><div class="message-content"><div class="message-author"><strong>Elara Veyne</strong><span>Ahora</span></div><p>${escapeHTML(text.line)}</p><div class="action">${escapeHTML(text.sceneAction)}</div></div>`;
  }
  chatArea.appendChild(row);
  chatArea.scrollTop = chatArea.scrollHeight;
}

$("#composer").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  appendMessage(text, "user");
  input.value = "";
  input.style.height = "38px";
  addMemory(text);

  const send = $("#sendButton");
  send.disabled = true;
  setTimeout(() => {
    appendMessage(buildResponse(text), "assistant");
    send.disabled = false;
  }, 650);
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

$("#settingsButton").addEventListener("click", () => {
  $("#playerName").value = settings.playerName;
  $("#narrativeStyle").value = settings.narrativeStyle;
  $("#memoryToggle").checked = settings.memoryEnabled;
  settingsDialog.showModal();
});

$("#saveSettings").addEventListener("click", () => {
  settings = {
    playerName: $("#playerName").value.trim() || "Rowan",
    narrativeStyle: $("#narrativeStyle").value,
    memoryEnabled: $("#memoryToggle").checked
  };
  localStorage.setItem("lumen-settings", JSON.stringify(settings));
  settingsDialog.close();
});

$("#clearMemory").addEventListener("click", () => {
  memories = [];
  localStorage.removeItem("lumen-memories");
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
    const data = await response.json();
    const pages = data.query?.pages ? Object.values(data.query.pages) : [];
    if (!pages.length) {
      results.innerHTML = '<p class="empty-state">No encontramos resultados. Prueba con un término más concreto.</p>';
      return;
    }
    results.innerHTML = pages.map((page) => `
      <div class="research-result">
        <strong>${escapeHTML(page.title)}</strong>
        <p>${escapeHTML((page.extract || "").slice(0, 230))}${page.extract?.length > 230 ? "…" : ""}</p>
        <button type="button" data-title="${escapeHTML(page.title)}" data-text="${escapeHTML((page.extract || "").slice(0, 180))}">Añadir al lore</button>
      </div>
    `).join("");
    $$(".research-result button", results).forEach((button) => {
      button.addEventListener("click", () => {
        loreNotes.push({ title: button.dataset.title, text: button.dataset.text });
        localStorage.setItem("lumen-lore", JSON.stringify(loreNotes));
        renderLore();
        addMemory(`Investigado: ${button.dataset.title}`, "Lore");
        button.textContent = "Añadido";
        button.disabled = true;
      });
    });
  } catch (error) {
    results.innerHTML = '<p class="empty-state">No fue posible consultar Wikipedia. Revisa tu conexión e inténtalo de nuevo.</p>';
  }
}

renderMemories();
renderLore();
