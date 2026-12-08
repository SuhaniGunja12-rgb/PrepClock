const themeToggleBtn = document.getElementById("themeToggleBtn");

// Apply saved theme
function applyTheme() {
  const savedTheme = localStorage.getItem("goaloraTheme") || "light";

  document.body.classList.toggle("dark-mode", savedTheme === "dark");

  if (themeToggleBtn) {
    themeToggleBtn.textContent =
      savedTheme === "dark" ? "☀️ Light Mode" : "🌙 Dark Mode";
  }
}

applyTheme();

// Theme toggle
if (themeToggleBtn) {
  themeToggleBtn.addEventListener("click", () => {
    const isDark = document.body.classList.contains("dark-mode");

    localStorage.setItem(
      "goaloraTheme",
      isDark ? "light" : "dark"
    );

    applyTheme();
  });
}