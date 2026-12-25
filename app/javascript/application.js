import * as Turbo from "@hotwired/turbo";
import { Application, Controller } from "@hotwired/stimulus";
import {
  createIcons,
  Flower,
  MessagesSquare,
  BookOpen,
  NotebookPen,
  Info,
  Sun,
  Moon,
  Menu,
  UserRound,
  History,
  Plus,
  X,
  Trash2,
  Copy,
  Sparkles,
  ChevronDown,
  Mic,
  ArrowUp,
  Square,
  Leaf,
  Compass,
  Heart,
} from "lucide";
import "@fontsource-variable/manrope";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-500-italic.css";
import "@fontsource/noto-serif-devanagari/devanagari-400.css";
import "./style.css";

const app = Application.start();
app.register(
  "shell",
  class extends Controller {
    connect() {
      createIcons({
        icons: {
          Flower,
          MessagesSquare,
          BookOpen,
          NotebookPen,
          Info,
          Sun,
          Moon,
          Menu,
          UserRound,
          History,
          Plus,
          X,
          Trash2,
          Copy,
          Sparkles,
          ChevronDown,
          Mic,
          ArrowUp,
          Square,
          Leaf,
          Compass,
          Heart,
        },
      });
    }
    toggle() {
      document.querySelector("nav").classList.toggle("open");
    }
    close() {
      document.querySelector("nav").classList.remove("open");
    }
  },
);

app.register(
  "chat",
  class extends Controller {
    static targets = [
      "thread",
      "input",
      "status",
      "mic",
      "send",
      "stop",
      "history",
      "auth",
    ];
    static values = { signed: Boolean };
    connect() {
      this.Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
      this.micTarget.hidden = !this.Speech;
      this.resize();
      this.scroll();
    }
    disconnect() {
      this.stop();
      this.recognition?.abort();
    }
    history() {
      this.historyTarget.showModal();
    }
    listen() {
      if (this.recognition) {
        this.recognition.stop();
        return;
      }
      const speech = (this.recognition = new this.Speech());
      speech.lang = navigator.language;
      speech.onstart = () => (this.statusTarget.textContent = "Listening…");
      speech.onresult = (e) => {
        this.statusTarget.textContent = "";
        this.inputTarget.value = (
          this.inputTarget.value +
          " " +
          e.results[0][0].transcript
        )
          .trim()
          .slice(0, 4000);
        this.resize();
      };
      speech.onerror = () =>
        (this.statusTarget.textContent =
          "Voice unavailable. Check microphone access or type instead.");
      speech.onend = () => {
        this.recognition = null;
        if (this.statusTarget.textContent === "Listening…")
          this.statusTarget.textContent = "";
      };
      speech.start();
    }
    async copy(e) {
      const button = e.currentTarget;
      try {
        await navigator.clipboard.writeText(
          button.closest("article").querySelector("div").innerText,
        );
        button.textContent = "Copied";
      } catch {
        button.textContent = "Copy unavailable";
      }
      setTimeout(() => (button.textContent = "Copy"), 1600);
    }
    suggest(e) {
      this.inputTarget.value = e.currentTarget.dataset.prompt;
      this.resize();
      this.inputTarget.focus();
    }
    resize() {
      const el = this.inputTarget;
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 140) + "px";
    }
    enter(e) {
      if (e.key !== "Enter" || e.shiftKey || e.isComposing || e.keyCode === 229)
        return;
      e.preventDefault();
      this.inputTarget.form.requestSubmit();
    }
    stop() {
      this.controller?.abort();
    }
    scroll() {
      this.threadTarget.scrollTop = this.threadTarget.scrollHeight;
    }
    async send(e) {
      e.preventDefault();
      const message = this.inputTarget.value.trim();
      if (!message || this.controller) return;
      if (!this.signedValue) {
        this.authTarget.querySelector("[name=draft]").value = message;
        this.authTarget.showModal();
        return;
      }
      const form = e.currentTarget;
      const controller = (this.controller = new AbortController());
      this.stopTarget.hidden = false;
      this.sendTarget.hidden = true;
      this.inputTarget.value = "";
      this.resize();
      this.element.classList.add("active");
      this.statusTarget.replaceChildren();
      this.pending?.remove();
      this.reply?.remove();
      this.pending = document.createElement("p");
      this.pending.className = "question glass";
      this.pending.textContent = message;
      this.reply = document.createElement("article");
      this.reply.className = "answer glass";
      this.reply.textContent = "Thinking…";
      this.threadTarget.append(this.pending, this.reply);
      this.scroll();
      try {
        const res = await fetch("/api/chat/stream", {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": document.querySelector("[name=csrf-token]").content,
          },
          body: JSON.stringify({
            message,
            conversation_id: form.elements.conversation_id.value || null,
            model: form.elements.model.value,
          }),
        });
        if (res.status === 401) return Turbo.visit("/login");
        if (!res.ok)
          throw Error(
            res.status === 429
              ? "Please wait a minute before trying again."
              : "Unable to send this message.",
          );
        let buffer = "",
          answer = "";
        for await (const part of res.body.pipeThrough(
          new TextDecoderStream(),
        )) {
          const blocks = (buffer + part).split("\n\n");
          buffer = blocks.pop();
          for (const block of blocks) {
            const event = block.match(/^event:\s*(\w+)/m)?.[1];
            const data = JSON.parse(block.match(/^data:\s*(.*)$/m)[1]);
            if (event === "token") {
              answer += data.text;
              this.reply.textContent = answer;
              this.scroll();
            }
            if (event === "error") throw Error(data.message);
            if (event === "done") {
              Turbo.visit("/chat?conv_id=" + data.conversation_id, {
                action: "replace",
              });
              return;
            }
          }
        }
        throw Error("The connection closed early.");
      } catch (error) {
        if (!this.element.isConnected) return;
        if (this.reply.textContent === "Thinking…") this.reply.remove();
        this.statusTarget.textContent = controller.signal.aborted
          ? "Stopped. "
          : error.message + " ";
        this.inputTarget.value = message;
        this.resize();
        const retry = document.createElement("button");
        retry.textContent = "Retry";
        retry.onclick = () => form.requestSubmit();
        this.statusTarget.append(retry);
      } finally {
        this.controller = null;
        if (this.element.isConnected) {
          this.sendTarget.hidden = false;
          this.stopTarget.hidden = true;
        }
      }
    }
  },
);
