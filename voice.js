"use strict";

// Both speech and keyboard input use the same trip state.
(() => {
  const recognitionType = window.SpeechRecognition || window.webkitSpeechRecognition;
  const status = el("voice-status");
  const mic = el("speak");
  const field = el("command");
  let recognition;

  function guide(input) {
    if (!input.trim()) return;
    const result = answerTripQuestion(input);
    const message = result.text;
    el("spoken").textContent = message;
    const actions = el("voice-actions");
    actions.replaceChildren();
    guideLinks(actions, result, guide);
    if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
      speechSynthesis.cancel();
      const speech = new SpeechSynthesisUtterance(message);
      speech.lang = "en-IN";
      speechSynthesis.speak(speech);
    }
  }

  mic.disabled = !recognitionType;
  status.textContent = recognitionType ? "Ready" : "Voice input unavailable. Type a command below.";
  mic.onclick = () => {
    window.speechSynthesis?.cancel();
    recognition = new recognitionType();
    recognition.lang = "en-IN";
    recognition.onstart = () => { mic.disabled = true; status.textContent = "Listening…"; };
    recognition.onresult = event => {
      field.value = event.results[0][0].transcript;
      status.textContent = "Heard you. Edit your words below if needed.";
      guide(field.value);
    };
    recognition.onerror = () => { status.textContent = "Could not hear you. Try again or type below."; };
    recognition.onend = () => { mic.disabled = false; if (status.textContent === "Listening…") status.textContent = "Ready"; };
    try { recognition.start(); } catch { status.textContent = "Microphone unavailable. Type your command."; }
  };
  el("quiet").onclick = () => { recognition?.abort(); window.speechSynthesis?.cancel(); status.textContent = "Stopped"; };
  el("voice-form").onsubmit = event => { event.preventDefault(); guide(field.value); };
})();
