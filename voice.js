"use strict";

// Both speech and keyboard input use the same trip state.
(() => {
  const recognitionType = window.SpeechRecognition || window.webkitSpeechRecognition;
  const status = el("voice-status");
  const mic = el("speak");
  const field = el("command");
  let recognition;
  let returning = false;
  let step = 0;
  let routeId;
  let lastAnswer = "";

  function say(message, leg) {
    lastAnswer = message;
    el("spoken").textContent = message;
    const link = el("voice-map");
    link.hidden = !leg;
    if (leg) link.href = legDirections(leg);
    if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
      speechSynthesis.cancel();
      const speech = new SpeechSynthesisUtterance(message);
      speech.lang = "en-IN";
      speechSynthesis.speak(speech);
    }
  }

  function selectRoute(id) {
    selected = id;
    update();
    routeId = activeRoute.id;
    step = 0;
  }

  function guide(input) {
    const q = input.toLowerCase().trim();
    if (!q) return;
    if (routeId !== activeRoute.id) {
      routeId = activeRoute.id;
      returning = false;
      step = 0;
    }
    if (/repeat|say again/.test(q) && lastAnswer) {
      const prior = el("voice-map").hidden ? null : el("voice-map").href;
      say(lastAnswer);
      if (prior) { el("voice-map").href = prior; el("voice-map").hidden = false; }
      return;
    }
    if (/take me home|return trip|go back to btm|head home/.test(q)) {
      selectRoute(middayRoute.id);
      returning = true;
    } else if (/high comfort|direct cab|end.to.end cab/.test(q)) {
      comfortLevel = 2;
      returning = false;
      selectRoute("cab");
    } else if (/take me to phoenix|start trip|basic comfort|start again|plan my trip/.test(q)) {
      comfortLevel = 0;
      returning = false;
      selectRoute(middayRoute.id);
    }
    const legs = returning ? middayRoute.returnLegs : activeRoute.legs;
    if (/next|continue/.test(q)) {
      if (step === legs.length - 1) {
        say("This is the final step. " + legs[step].detail, legs[step]);
        return;
      }
      step++;
    } else if (/previous|last step again|go back one/.test(q)) {
      step = Math.max(0, step - 1);
    } else if (/which bus|where.*board.*bus|bus number/.test(q)) {
      const bus = legs.findIndex(leg => leg.mode === "bus");
      if (bus < 0) { say("This route has no bus leg. Say basic comfort for the bus and metro trip."); return; }
      step = bus;
    } else if (/where.*board.*metro|which metro/.test(q)) {
      const rail = legs.findIndex(leg => legStyles[leg.mode].rail);
      if (rail < 0) { say("This route has no metro leg."); return; }
      step = rail;
    } else if (!/take me home|return trip|go back to btm|head home|comfort|cab|take me to phoenix|start trip|start again|plan my trip|current step|repeat|where do i get off/.test(q)) {
      const result = routeAnswer((returning ? "return " : "") + q, comparison);
      say(result.text);
      return;
    }
    say("Step " + (step + 1) + " of " + legs.length + ". " + legs[step].label + ". " + legs[step].detail, legs[step]);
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
