(function () {
    var root = document.documentElement;
    // The page stays hidden until its texts are in place, so nothing shifts.
    // Set first: the images still show if the language library failed to load.
    root.classList.add("ready");
    var select = document.getElementById("langSelect");
    var supported = ["ja", "en", "zh-Hans", "zh-Hant", "es", "ru", "de"];

    var i18nMeta = {
        ja: {
            title: "local-ai-chat-frontend — プライバシー重視のローカルLLMチャットUI",
            description: "Ollama / GPT4ALL / LM Studio / llama.cpp / OpenAI に対応した、ブラウザだけで動くプライバシー重視のチャットUI。バックエンドはお好きなローカルLLMプロバイダーを自由に選択、npx一発起動。",
        },
        en: {
            title: "local-ai-chat-frontend — Privacy-first Local LLM Chat UI",
            description: "A privacy-first chat UI that runs entirely in your browser — bring your own local LLM provider as the backend. Supports Ollama, GPT4ALL, LM Studio, llama.cpp, and OpenAI. Launch instantly with npx.",
        },
        "zh-Hans": {
            title: "local-ai-chat-frontend — 注重隐私的本地LLM聊天界面",
            description: "支持 Ollama / GPT4ALL / LM Studio / llama.cpp / OpenAI 的纯浏览器端隐私优先聊天界面。后端由您自由选择本地 LLM 提供商，npx 一键启动。",
        },
        "zh-Hant": {
            title: "local-ai-chat-frontend — 注重隱私的本機LLM聊天介面",
            description: "支援 Ollama / GPT4ALL / LM Studio / llama.cpp / OpenAI，完全在瀏覽器中執行的隱私優先聊天介面。後端由您自由選擇本機 LLM 供應商，npx 一鍵啟動。",
        },
        es: {
            title: "local-ai-chat-frontend — Chat UI local con LLM centrado en la privacidad",
            description: "Una interfaz de chat centrada en la privacidad que se ejecuta enteramente en su navegador — utilice su propio proveedor de LLM local como backend. Compatible con Ollama, GPT4ALL, LM Studio, llama.cpp y OpenAI. Se inicia al instante con npx.",
        },
        ru: {
            title: "local-ai-chat-frontend — Приватный чат-интерфейс для локальных LLM",
            description: "Чат-интерфейс с приоритетом приватности, работающий полностью в вашем браузере — подключите свой локальный провайдер LLM в качестве бэкенда. Поддерживает Ollama, GPT4ALL, LM Studio, llama.cpp и OpenAI. Мгновенный запуск через npx.",
        },
        de: {
            title: "local-ai-chat-frontend — Datenschutzorientierte Chat-Oberfläche für lokale LLMs",
            description: "Eine datenschutzorientierte Chat-Oberfläche, die vollständig in Ihrem Browser läuft — verwenden Sie Ihren eigenen lokalen LLM-Anbieter als Backend. Unterstützt Ollama, GPT4ALL, LM Studio, llama.cpp und OpenAI. Sofortiger Start mit npx.",
        },
    };

    // Noto fonts loaded only for the language that needs them.
    var cjkFonts = {
        ja: {
            name: "noto-sans-jp",
            integrity: "sha384-A1vUxwkHr5iGj7Ct5RUkXcD/1S39JWHFACh0CAEEIjkC9sSH+g29m83tKHg1xy05",
        },
        "zh-Hans": {
            name: "noto-sans-sc",
            integrity: "sha384-YoZOpvpouRgS6CGslBRV5/d9ruyzUPa8JmP+VTPtiip5uT7pxW0h8JWO22KvnJR7",
        },
        "zh-Hant": {
            name: "noto-sans-tc",
            integrity: "sha384-9PZ3Ee6+bKtoSCgPRdO9LoofbSMPZztsVvxAMNOoeDmcaAH0RUbZ0iUqMl7ScFPP",
        },
    };

    function loadFont(lang) {
        var font = cjkFonts[lang];
        if (!font || document.getElementById(font.name)) return;
        var link = document.createElement("link");
        link.id = font.name;
        link.rel = "stylesheet";
        link.href = "https://cdn.jsdelivr.net/npm/@fontsource-variable/" + font.name + "@6.0.0/index.css";
        link.integrity = font.integrity;
        link.crossOrigin = "anonymous";
        document.head.appendChild(link);
    }

    var store = {
        get: function () {
            try {
                return localStorage.getItem("lac_landing_lang");
            } catch (e) {
                return null;
            }
        },
        set: function (v) {
            try {
                localStorage.setItem("lac_landing_lang", v);
            } catch (e) {
                /* ignore */
            }
        },
    };

    function detectLang() {
        var saved = store.get();
        // "zh" was saved before Chinese was split; it meant Simplified.
        if (saved === "zh") saved = "zh-Hans";
        if (saved && supported.indexOf(saved) !== -1) return saved;
        var nav = (navigator.language || "en").toLowerCase();
        if (nav.indexOf("ja") === 0) return "ja";
        if (/^zh-(hant|tw|hk|mo)/.test(nav)) return "zh-Hant";
        if (nav.indexOf("zh") === 0) return "zh-Hans";
        if (nav.indexOf("es") === 0) return "es";
        if (nav.indexOf("ru") === 0) return "ru";
        if (nav.indexOf("de") === 0) return "de";
        return "en";
    }

    var ml = new MultilanguageJS({
        languages: supported,
        defaultLanguage: "en",
    });

    function apply(lang) {
        if (supported.indexOf(lang) === -1) lang = "en";
        loadFont(lang);
        ml.setLanguage(lang);
        root.lang = lang;
        var meta = i18nMeta[lang];
        document.title = meta.title;
        var descTag = document.querySelector('meta[name="description"]');
        if (descTag) descTag.setAttribute("content", meta.description);
        if (select) select.value = lang;
    }

    var initial = detectLang();
    apply(initial);

    if (select) {
        select.addEventListener("change", function () {
            apply(select.value);
            store.set(select.value);
        });
    }

    document.querySelectorAll(".copy-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
            var code = btn.closest(".code-row").querySelector("code");
            navigator.clipboard.writeText(code.textContent).then(function () {
                btn.classList.add("copied");
                setTimeout(function () {
                    btn.classList.remove("copied");
                }, 1500);
            });
        });
    });
})();
