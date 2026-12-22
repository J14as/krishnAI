(function () {
    const app = document.getElementById('chat-app');
    if (!app) return;

    const convList = document.getElementById('conv-list');
    const chatScroll = document.getElementById('chat-scroll');
    const chatThread = document.getElementById('chat-thread');
    const chatTitle = document.getElementById('chat-title');
    const form = document.getElementById('chat-form');
    const textarea = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');
    const stopBtn = document.getElementById('stop-btn');
    const newChatBtn = document.getElementById('new-chat-btn');
    const sidebarToggle = document.getElementById('sidebar-toggle');
    const sidebarClose = document.getElementById('sidebar-close');
    const sidebarBackdrop = document.getElementById('sidebar-backdrop');
    const avatarSrc = app.dataset.avatar || '/static/images/logo.jpeg';

    let currentConvId = parseInt(app.dataset.convId, 10) || null;
    let activeController = null;
    let lastFailedPrompt = '';
    const messageCache = new Map();

    const STARTERS = [
        'I feel overwhelmed by my upcoming exams. How do I stay calm?',
        'How do I stop comparing myself to others?',
        'I have no motivation to study today. What should I do?',
        'How do I make peace with a mistake I keep replaying?'
    ];

    /* ── Safe HTML escaping + lightweight markdown formatter ── */
    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatInline(text) {
        let s = escapeHtml(text);
        s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/\*(?!\s)(.+?)(?<!\s)\*/g, '<em>$1</em>');
        return s;
    }

    function renderMarkdown(raw) {
        const text = (raw || '').replace(/\r\n/g, '\n').trim();
        if (!text) return '';
        const blocks = text.split(/\n{2,}/);
        return blocks.map(function (block) {
            const lines = block.split('\n');
            const isList = lines.every(function (l) { return /^\s*[-*•]\s+/.test(l); });
            if (isList) {
                const items = lines
                    .map(function (l) { return '<li>' + formatInline(l.replace(/^\s*[-*•]\s+/, '')) + '</li>'; })
                    .join('');
                return '<ul>' + items + '</ul>';
            }
            return '<p>' + lines.map(formatInline).join('<br>') + '</p>';
        }).join('');
    }

    /* ── Hydrate existing server-rendered Krishna messages ── */
    chatThread.querySelectorAll('.msg-content[data-raw]').forEach(function (el) {
        el.innerHTML = renderMarkdown(el.dataset.raw);
    });

    /* ── Scroll helpers ── */
    function scrollToBottom(force) {
        if (!chatScroll) return;
        const distFromBottom = chatScroll.scrollHeight - chatScroll.scrollTop - chatScroll.clientHeight;
        if (force || distFromBottom < 140) {
            chatScroll.scrollTop = chatScroll.scrollHeight;
        }
    }

    /* ── Auto-resize textarea ── */
    function resizeTextarea() {
        textarea.style.height = 'auto';
        textarea.style.height = Math.min(textarea.scrollHeight, 160) + 'px';
        sendBtn.disabled = !textarea.value.trim();
    }

    /* ── Mobile sidebar controls ── */
    function setSidebarOpen(open) {
        app.classList.toggle('sidebar-open', open);
    }
    if (sidebarToggle) sidebarToggle.addEventListener('click', function () { setSidebarOpen(true); });
    if (sidebarClose) sidebarClose.addEventListener('click', function () { setSidebarOpen(false); });
    if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', function () { setSidebarOpen(false); });

    /* ── Build DOM nodes ── */
    function buildWelcomeHtml() {
        const buttons = STARTERS.map(function (q) {
            return '<button type="button" class="starter-btn" data-prompt="' + escapeHtml(q) + '">' + escapeHtml(q) + '</button>';
        }).join('');
        return (
            '<div class="chat-welcome" id="chat-welcome">' +
            '<img src="' + escapeHtml(avatarSrc) + '" alt="KrishnAI" class="welcome-avatar">' +
            '<h2>What is weighing on your mind?</h2>' +
            '<p>Share a worry, a question, or a quiet thought. Receive calm, grounded guidance inspired by the Gita.</p>' +
            '<div class="starter-grid">' + buttons + '</div>' +
            '</div>'
        );
    }

    function createCopyButton(getText) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'msg-tool-btn copy-btn';
        btn.innerHTML =
            '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>' +
            '<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>' +
            '<span>Copy</span>';
        btn.addEventListener('click', function () {
            const text = getText();
            if (!text || !navigator.clipboard) return;
            navigator.clipboard.writeText(text).then(function () {
                const label = btn.querySelector('span');
                label.textContent = 'Copied';
                setTimeout(function () { label.textContent = 'Copy'; }, 1400);
            });
        });
        return btn;
    }

    function appendUserMessage(text) {
        const welcome = document.getElementById('chat-welcome');
        if (welcome) welcome.remove();

        const wrap = document.createElement('div');
        wrap.className = 'msg msg-user';
        wrap.innerHTML = '<div class="msg-bubble">' + escapeHtml(text) + '</div>';
        chatThread.appendChild(wrap);
        scrollToBottom(true);
    }

    function appendKrishnaPlaceholder() {
        const wrap = document.createElement('div');
        wrap.className = 'msg msg-krishna';
        wrap.innerHTML =
            '<div class="msg-krishna-row">' +
            '<img src="' + escapeHtml(avatarSrc) + '" alt="Krishna" class="msg-avatar">' +
            '<div class="msg-krishna-body">' +
            '<div class="msg-author">🦚 Krishna</div>' +
            '<div class="msg-content"><div class="thinking-dots"><span></span><span></span><span></span></div></div>' +
            '<div class="msg-tools"></div>' +
            '</div>' +
            '</div>';
        chatThread.appendChild(wrap);
        scrollToBottom(true);
        return {
            el: wrap,
            contentEl: wrap.querySelector('.msg-content'),
            toolsEl: wrap.querySelector('.msg-tools')
        };
    }

    function renderMessages(messages) {
        if (!messages || messages.length === 0) {
            chatThread.innerHTML = buildWelcomeHtml();
            return;
        }
        chatThread.innerHTML = '';
        messages.forEach(function (m) {
            appendUserMessage(m.user_message);
            const node = appendKrishnaPlaceholder();
            node.contentEl.dataset.raw = m.ai_response;
            node.contentEl.innerHTML = renderMarkdown(m.ai_response);
            node.toolsEl.appendChild(createCopyButton(function () { return m.ai_response; }));
        });
        scrollToBottom(true);
    }

    /* ── Attach copy buttons to initial SSR messages ── */
    chatThread.querySelectorAll('.msg-krishna').forEach(function (msgEl) {
        const contentEl = msgEl.querySelector('.msg-content');
        const toolsEl = msgEl.querySelector('.msg-tools');
        if (contentEl && toolsEl && !toolsEl.querySelector('.copy-btn')) {
            toolsEl.appendChild(createCopyButton(function () { return contentEl.dataset.raw || contentEl.innerText; }));
        }
    });

    /* ── Sidebar row helper ── */
    function setActiveConvRow(id) {
        convList.querySelectorAll('.conv-row').forEach(function (row) {
            row.classList.toggle('active', parseInt(row.dataset.convId, 10) === id);
        });
    }

    function upsertConvRow(id, title, makeActive) {
        let row = convList.querySelector('.conv-row[data-conv-id="' + id + '"]');
        if (row) {
            const titleEl = row.querySelector('.conv-title-text');
            if (titleEl && title) titleEl.textContent = title;
        } else {
            const empty = convList.querySelector('.conv-empty');
            if (empty) empty.remove();

            row = document.createElement('div');
            row.className = 'conv-row';
            row.dataset.convId = String(id);
            row.innerHTML =
                '<button type="button" class="conv-link">' +
                '<span class="conv-title-text">' + escapeHtml(title || 'New Chat') + '</span>' +
                '</button>' +
                '<button type="button" class="conv-del-btn" title="Delete conversation" aria-label="Delete conversation">' +
                '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
                '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
                '</button>';
            convList.prepend(row);
        }
        if (makeActive) {
            setActiveConvRow(id);
            if (chatTitle && title) chatTitle.textContent = title;
        }
    }

    /* ── Instant conversation switching ── */
    async function loadConversation(convId) {
        if (!convId || convId === currentConvId) {
            setSidebarOpen(false);
            return;
        }
        if (activeController) {
            activeController.abort();
            activeController = null;
            form.classList.remove('is-streaming');
        }

        currentConvId = convId;
        setActiveConvRow(convId);
        setSidebarOpen(false);

        const url = new URL(window.location.href);
        url.searchParams.set('conv_id', String(convId));
        window.history.replaceState({}, '', url.toString());

        if (messageCache.has(convId)) {
            const cached = messageCache.get(convId);
            if (chatTitle) chatTitle.textContent = cached.title;
            renderMessages(cached.messages);
            return;
        }

        chatThread.innerHTML =
            '<div class="thread-loading">' +
            '<div class="skel w-60"></div>' +
            '<div class="skel w-85"></div>' +
            '<div class="skel w-70"></div>' +
            '<div class="skel w-45"></div>' +
            '</div>';

        try {
            const res = await fetch('/api/conversations/' + convId + '/messages', {
                headers: { 'Accept': 'application/json' }
            });
            if (!res.ok) throw new Error('Could not load conversation.');
            const data = await res.json();
            messageCache.set(convId, data);
            if (currentConvId === convId) {
                if (chatTitle) chatTitle.textContent = data.title;
                renderMessages(data.messages);
            }
        } catch (err) {
            chatThread.innerHTML = '<div class="empty-note">Could not load this conversation. Please refresh the page.</div>';
        }
    }

    /* ── Create new conversation without reload ── */
    async function createConversation() {
        if (activeController) {
            activeController.abort();
            activeController = null;
            form.classList.remove('is-streaming');
        }
        try {
            const res = await fetch('/api/conversations', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ title: 'New Chat' })
            });
            if (!res.ok) throw new Error('Failed to create chat');
            const conv = await res.json();
            currentConvId = conv.id;
            messageCache.set(conv.id, { id: conv.id, title: conv.title, messages: [] });
            upsertConvRow(conv.id, conv.title, true);
            renderMessages([]);
            setSidebarOpen(false);
            const url = new URL(window.location.href);
            url.searchParams.set('conv_id', String(conv.id));
            window.history.replaceState({}, '', url.toString());
            textarea.focus();
        } catch (err) {
            console.error(err);
        }
    }

    /* ── Delete conversation without reload ── */
    async function deleteConversation(convId, rowEl) {
        if (!confirm('Delete this conversation?')) return;
        try {
            const res = await fetch('/api/conversations/' + convId, {
                method: 'DELETE',
                headers: { 'Accept': 'application/json' }
            });
            if (!res.ok) throw new Error('Delete failed');
            messageCache.delete(convId);
            rowEl.remove();

            if (convId === currentConvId) {
                const nextRow = convList.querySelector('.conv-row');
                if (nextRow) {
                    await loadConversation(parseInt(nextRow.dataset.convId, 10));
                } else {
                    currentConvId = null;
                    if (chatTitle) chatTitle.textContent = 'New Chat';
                    convList.innerHTML = '<p class="conv-empty">No conversations yet.</p>';
                    renderMessages([]);
                }
            }
        } catch (err) {
            console.error(err);
        }
    }

    /* ── Stream a message via SSE ── */
    async function sendMessage(text) {
        const message = (text || '').trim();
        if (!message || activeController) return;

        lastFailedPrompt = message;
        textarea.value = '';
        resizeTextarea();

        appendUserMessage(message);
        const placeholder = appendKrishnaPlaceholder();
        form.classList.add('is-streaming');

        const controller = new AbortController();
        activeController = controller;

        let accumulated = '';
        let rafPending = false;
        let finished = false;

        function paint(withCaret) {
            rafPending = false;
            placeholder.contentEl.dataset.raw = accumulated;
            const html = renderMarkdown(accumulated);
            placeholder.contentEl.innerHTML = withCaret ? (html + '<span class="streaming-caret"></span>') : html;
            scrollToBottom(false);
        }

        function schedulePaint() {
            if (!rafPending) {
                rafPending = true;
                requestAnimationFrame(function () { paint(true); });
            }
        }

        try {
            const res = await fetch('/api/chat/stream', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'text/event-stream'
                },
                body: JSON.stringify({
                    message: message,
                    conversation_id: currentConvId
                }),
                signal: controller.signal
            });

            if (!res.ok || !res.body) {
                const errData = await res.json().catch(function () { return {}; });
                throw new Error(errData.error || 'Request failed (' + res.status + ')');
            }

            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const result = await reader.read();
                if (result.done) break;
                buffer += decoder.decode(result.value, { stream: true });

                const events = buffer.split('\n\n');
                buffer = events.pop() || '';

                for (let i = 0; i < events.length; i++) {
                    const block = events[i];
                    let eventType = 'message';
                    let dataLine = '';
                    block.split('\n').forEach(function (line) {
                        if (line.startsWith('event:')) eventType = line.slice(6).trim();
                        else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
                    });
                    if (!dataLine) continue;

                    const payload = JSON.parse(dataLine);
                    if (eventType === 'meta') {
                        currentConvId = payload.conversation_id;
                        upsertConvRow(payload.conversation_id, payload.title, true);
                        const url = new URL(window.location.href);
                        url.searchParams.set('conv_id', String(payload.conversation_id));
                        window.history.replaceState({}, '', url.toString());
                    } else if (eventType === 'token') {
                        accumulated += payload.text;
                        schedulePaint();
                    } else if (eventType === 'done') {
                        finished = true;
                        upsertConvRow(payload.conversation_id, payload.title, true);
                        messageCache.delete(payload.conversation_id);
                    } else if (eventType === 'error') {
                        throw new Error(payload.message || 'Could not generate a response.');
                    }
                }
            }

            paint(false);
            if (accumulated) {
                placeholder.toolsEl.appendChild(createCopyButton(function () { return accumulated; }));
            }
            if (!finished && !accumulated) {
                throw new Error('Connection closed before a response arrived.');
            }
        } catch (err) {
            if (err.name === 'AbortError') {
                if (accumulated) {
                    paint(false);
                    placeholder.toolsEl.appendChild(createCopyButton(function () { return accumulated; }));
                } else {
                    placeholder.contentEl.innerHTML = '<p style="color:var(--ink-muted);font-family:var(--font-sans);font-size:0.88rem;">Response stopped.</p>';
                }
            } else {
                const msg = err && err.message ? err.message : 'Something went wrong.';
                placeholder.contentEl.innerHTML =
                    '<div class="msg-error-box">' +
                    '<span>' + escapeHtml(msg) + '</span>' +
                    '<button type="button" class="btn btn-secondary btn-sm retry-btn">Retry</button>' +
                    '</div>';
                const retryBtn = placeholder.contentEl.querySelector('.retry-btn');
                if (retryBtn) {
                    retryBtn.addEventListener('click', function () {
                        placeholder.el.remove();
                        sendMessage(lastFailedPrompt);
                    });
                }
            }
        } finally {
            activeController = null;
            form.classList.remove('is-streaming');
            resizeTextarea();
            textarea.focus();
        }
    }

    /* ── Event wiring ── */
    form.addEventListener('submit', function (e) {
        e.preventDefault();
        sendMessage(textarea.value);
    });

    textarea.addEventListener('input', resizeTextarea);
    textarea.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage(textarea.value);
        }
    });

    stopBtn.addEventListener('click', function () {
        if (activeController) activeController.abort();
    });

    if (newChatBtn) newChatBtn.addEventListener('click', createConversation);

    convList.addEventListener('click', function (e) {
        const delBtn = e.target.closest('.conv-del-btn');
        if (delBtn) {
            const row = delBtn.closest('.conv-row');
            if (row) deleteConversation(parseInt(row.dataset.convId, 10), row);
            return;
        }
        const link = e.target.closest('.conv-link');
        if (link) {
            const row = link.closest('.conv-row');
            if (row) loadConversation(parseInt(row.dataset.convId, 10));
        }
    });

    chatThread.addEventListener('click', function (e) {
        const starter = e.target.closest('.starter-btn');
        if (starter && starter.dataset.prompt) {
            sendMessage(starter.dataset.prompt);
        }
    });

    // Keyboard shortcut: Ctrl/Cmd + K starts a new chat
    document.addEventListener('keydown', function (e) {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            createConversation();
        }
    });

    // Initial state
    resizeTextarea();
    scrollToBottom(true);
    if (window.innerWidth > 860) textarea.focus();
})();
