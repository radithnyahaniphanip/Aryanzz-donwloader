(() => {
  "use strict";

  const trigger = document.getElementById("aryanzzMusicShortcut");
  const dialog = document.getElementById("aryanzzMusicDialog");
  if (!trigger || !dialog || typeof dialog.showModal !== "function") return;

  const closeButtons = dialog.querySelectorAll("[data-music-dialog-close]");
  const closeDialog = () => {
    if (dialog.open) dialog.close();
  };

  trigger.addEventListener("click", () => {
    if (!dialog.open) dialog.showModal();
  });

  closeButtons.forEach(button => button.addEventListener("click", closeDialog));
  dialog.addEventListener("click", event => {
    if (event.target === dialog) closeDialog();
  });
  dialog.addEventListener("close", () => {
    trigger.focus({ preventScroll: true });
  });
})();
