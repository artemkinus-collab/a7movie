/* A7 Movie Studio — static frontend shell. No backend or fake authentication. */
const $ = id => document.getElementById(id);
const views = ["films", "upload", "settings"];
function showMessage(id, message, error = false) {
  const node = $(id); if (!node) return;
  node.textContent = message; node.classList.toggle("error", error);
}
function setView(view) {
  views.forEach(name => $(name + "-view").classList.toggle("hidden", name !== view));
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === view));
  $("page-title").textContent = ({films:"Все фильмы",upload:"Добавить фильм",settings:"Настройки"})[view];
}
function openPreview() { $("login-screen").classList.add("hidden"); $("app-screen").classList.remove("hidden"); setView("films"); }
function closePreview() { $("app-screen").classList.add("hidden"); $("login-screen").classList.remove("hidden"); }
$("login-form").addEventListener("submit", event => {
  event.preventDefault();
  showMessage("login-message", "Настоящий вход ещё не подключён. Предпросмотр не создаёт аккаунт и не проверяет пароль.", true);
});
$("preview-button").addEventListener("click", openPreview);
$("exit-preview").addEventListener("click", closePreview);
document.querySelectorAll(".nav-item").forEach(button => button.addEventListener("click", () => setView(button.dataset.view)));
$("save-display").addEventListener("click", () => {
  const prefs = {density:$("density-select").value, large:$("large-preview").checked};
  document.body.dataset.density = prefs.density; document.body.classList.toggle("large-preview", prefs.large);
  try { localStorage.setItem("a7-display", JSON.stringify(prefs)); } catch {}
  showMessage("settings-message", "Настройки отображения сохранены в этом браузере.");
});
try {
  const prefs = JSON.parse(localStorage.getItem("a7-display") || "{}");
  if (prefs.density) { $("density-select").value = prefs.density; document.body.dataset.density = prefs.density; }
  if (prefs.large) { $("large-preview").checked = true; document.body.classList.add("large-preview"); }
} catch {}
