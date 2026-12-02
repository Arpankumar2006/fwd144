const STORAGE_KEYS = {
    users: 'hostify_students',
    requests: 'hostify_requests_v2',
    messageLogs: 'hostify_message_logs',
    activeUser: 'hostify_active_user'
};
const ADMIN_EMAIL = 'warden@hostify.local';
const ADMIN_PASSWORD = 'admin123';
const ISSUE_CATEGORIES = ['Electrical', 'Plumbing', 'Housekeeping'];
let studentAuthMode = 'login';
let selectedRequestId = null;
const $ = id => document.getElementById(id);
const emailKey = email => String(email || '').trim().toLowerCase();
const wordCount = text => text.trim() ? text.trim().split(/\s+/).length : 0;
const ratingText = value => `${'★'.repeat(value)}${'☆'.repeat(5 - value)} (${value}/5)`;
const dateValue = () => {
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
};
const formatDate = value => value ? new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    year: 'numeric', month: 'long', day: 'numeric'
}) : '';
const homePath = () => location.pathname.includes('/pages/') ? '../index.html' : 'index.html';
function readValue(key, fallback) {
    const stored = localStorage.getItem(key);
    if (stored === null) return fallback;
    try { return JSON.parse(stored); }
    catch (error) { console.error(`Unable to read ${key} from local storage.`, error); throw new Error('Saved portal data is unreadable. Please check this browser’s local storage.'); }
}
function readList(key) {
    const value = readValue(key, []);
    if (!Array.isArray(value)) throw new Error('Saved portal data has an unexpected format.');
    return value;
}
function readLogs() {
    const logs = readValue(STORAGE_KEYS.messageLogs, { feedback: [], contacts: [] });
    if (!logs || !Array.isArray(logs.feedback) || !Array.isArray(logs.contacts)) throw new Error('Saved feedback and contact logs have an unexpected format.');
    return logs;
}
function saveValue(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
}
function makeId(prefix, entries) {
    let id;
    do {
        id = `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    } while (entries.some(entry => entry.id === id));
    return id;
}
function message(element, text, isError = false) {
    if (!element) return;
    element.textContent = text;
    element.classList.toggle('error-message', isError);
}
function element(tag, className = '', text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}
function button(text, className, handler) {
    const node = element('button', className, text);
    node.type = 'button';
    node.addEventListener('click', handler);
    return node;
}
function hide(node, value) {
    if (!node) return;
    node.hidden = value;
    if (!value) node.style.removeProperty('display');
}
function updateAuthFields() {
    const role = $('login-role').value;
    const isStudent = role === 'student';
    const isAdmin = role === 'admin';
    const signup = isStudent && studentAuthMode === 'signup';
    const showFields = (isStudent && studentAuthMode !== '') || isAdmin;
    const groups = [
        ['student-auth', !isStudent], ['auth-name-group', !signup], ['auth-block-group', !signup],
        ['auth-tower-group', !signup], ['auth-room-group', !signup], ['auth-email-group', !showFields],
        ['auth-password-group', !showFields], ['admin-credentials', !isAdmin], ['auth-submit', !showFields]
    ];
    groups.forEach(([id, hidden]) => hide($(id), hidden));
    ['auth-name', 'auth-block', 'auth-tower', 'auth-room'].forEach(id => $(id).required = signup);
    $('auth-tower').disabled = !signup || !$('auth-block').value;
    $('auth-password').required = showFields;
    $('auth-password').autocomplete = signup ? 'new-password' : 'current-password';
    $('auth-submit').textContent = isAdmin || studentAuthMode === 'login' ? 'Log In' : 'Create Account';
}
function setStudentAuthMode(mode) {
    studentAuthMode = mode;
    document.querySelectorAll('.mode-button').forEach(node => {
        const active = node.dataset.mode === mode;
        node.classList.toggle('active', active);
        node.setAttribute('aria-pressed', String(active));
    });
    $('student-mode-help').textContent = mode === 'signup' ? 'Enter your block, tower, and alphanumeric room number once during account creation.' : 'Use the email and password registered on this browser.';
    message($('auth-message'), '');
    updateAuthFields();
}
function handleAuthSubmit(event) {
    event.preventDefault();
    const status = $('auth-message');
    message(status, '');
    const role = $('login-role').value;
    const email = emailKey($('auth-email').value);
    const password = $('auth-password').value;
    let user;
    try {
        if (role === 'admin') {
            if (email !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
                message(status, 'The administrator email or password is incorrect.', true);
                return;
            }
            user = { role: 'admin', name: 'Hostel Warden', email: ADMIN_EMAIL };
        } else if (role === 'student' && studentAuthMode === 'signup') {
            const name = $('auth-name').value.trim();
            const block = $('auth-block').value;
            const tower = $('auth-tower').value;
            const roomNumber = $('auth-room').value.trim();
            const validBlock = ['A', 'B'].includes(block);
            const validTower = validBlock && new RegExp(`^${block}[1-5]$`).test(tower);
            const validRoom = /^[A-Za-z0-9]+$/.test(roomNumber);
            if (!name || !validBlock || !validTower || !validRoom || !email || !$('auth-email').validity.valid || password.length < 6) {
                message(status, 'Enter your name, choose a valid block and tower, enter an alphanumeric room number and valid email, and use a password of at least 6 characters.', true);
                return;
            }
            const users = readList(STORAGE_KEYS.users);
            if (users.some(item => emailKey(item.email) === email)) return message(status, 'An account with this email already exists. Please log in instead.', true);
            const student = { name, block, tower, roomNumber, email, password };
            users.push(student);
            saveValue(STORAGE_KEYS.users, users);
            user = { role: 'student', name, block, tower, roomNumber, email };
        } else if (role === 'student' && studentAuthMode === 'login') {
            const student = readList(STORAGE_KEYS.users).find(item => emailKey(item.email) === email && item.password === password);
            if (!student) return message(status, 'No matching student account was found. Sign up first or check your email and password.', true);
            user = { role: 'student', name: student.name, email: student.email, block: student.block || '', tower: student.tower || '', roomNumber: student.roomNumber || '' };
        } else {
            return message(status, 'Choose Admin or Student, then select a student account action.', true);
        }
        saveValue(STORAGE_KEYS.activeUser, user);
        $('authForm').reset();
        renderDashboard(user);
    } catch (error) {
        console.error('Unable to complete sign-in.', error);
        message(status, error.message || 'Unable to save or read local portal data.', true);
    }
}
function renderDashboard(user) {
    if (!$('view-home') || !$('view-dashboard')) return;
    hide($('view-home'), true); hide($('home-content'), true); hide($('view-dashboard'), false);
    hide($('nav-dashboard'), false); hide($('nav-logout'), false);
    $('user-display').textContent = user.name;
    $('role-display').textContent = user.role === 'admin' ? 'Administrator' : user.email;
    const admin = user.role === 'admin';
    if (!admin) ['block', 'tower', 'room'].forEach(key => {
        $(`profile-${key}`).value = key === 'block' ? (user.block ? `Block ${user.block}` : '') : user[key === 'room' ? 'roomNumber' : key] || '';
    });
    hide($('admin-panel'), !admin); hide($('student-panel'), admin);
    try {
        if (admin) {
            renderAdminRequests();
            try { renderAdminLogs(); }
            catch (error) {
                console.error('Unable to display feedback and contact logs.', error);
                $('feedback-log').textContent = $('contact-log').textContent = error.message || 'Unable to load saved logs.';
            }
        } else renderStudentRequests(user.email);
    } catch (error) {
        console.error('Unable to display saved requests.', error);
        const target = $(admin ? 'admin-pending' : 'student-requests');
        if (target) target.textContent = error.message || 'Unable to load saved requests.';
    }
}
function logoutUser(event) {
    if (event) event.preventDefault();
    try { localStorage.removeItem(STORAGE_KEYS.activeUser); }
    catch (error) {
        console.error('Unable to clear the active session.', error);
        alert('Could not sign out because browser storage is unavailable.');
        return;
    }
    location.href = homePath();
}
function showDashboardView() {
    try {
        const user = readValue(STORAGE_KEYS.activeUser, null);
        if (!user) { location.href = homePath(); return; }
        renderDashboard(user);
    } catch (error) {
        alert(error.message || 'Unable to open the dashboard.');
        location.href = homePath();
    }
}
function renderTimeline(request) {
    const timeline = element('div', 'request-timeline');
    const stages = ['Request submitted', 'Timeline assigned', 'Completed'];
    const progress = request.status === 'completed' ? 100 : request.timelineDate ? 55 : 15;
    const track = element('div', 'progress-track');
    const fill = element('span', 'progress-fill');
    fill.style.width = `${progress}%`;
    track.appendChild(fill); timeline.appendChild(track);
    const labels = element('div', 'timeline-labels');
    stages.forEach((stage, index) => {
        const done = index === 0 || (index === 1 && Boolean(request.timelineDate)) || (index === 2 && request.status === 'completed');
        labels.appendChild(element('span', done ? 'timeline-label complete' : 'timeline-label', stage));
    });
    timeline.appendChild(labels);
    const status = request.status === 'completed' ? 'Completed' : request.timelineDate
        ? `Timeline assigned · Expected by ${formatDate(request.timelineDate)}` : 'Awaiting admin';
    timeline.appendChild(element('strong', 'timeline-status', status));
    return timeline;
}
function requestCard(request, includeStudent) {
    const card = element('article', 'request-card');
    const header = element('div', 'request-card-header');
    header.append(
        element('h4', '', `${request.category} · ${request.room}`),
        element('span', 'ticket-id', request.id)
    );
    card.appendChild(header);
    if (includeStudent) card.appendChild(element('p', 'request-owner', `${request.studentName} · ${request.studentEmail}`));
    card.append(element('p', 'request-description', request.description), renderTimeline(request));
    return card;
}
function renderStudentRequests(email) {
    const container = $('student-requests');
    container.replaceChildren();
    const requests = readList(STORAGE_KEYS.requests)
        .filter(item => emailKey(item.studentEmail) === emailKey(email));
    if (!requests.length) return container.appendChild(element('p', 'empty-state', 'You have not submitted any requests yet.'));
    requests.forEach(request => {
        const card = requestCard(request, false);
        if (request.status !== 'completed') {
            const otp = element('p', 'otp-display');
            otp.append(element('span', '', 'Your verification OTP: '), element('strong', '', request.otp));
            card.appendChild(otp);
        } else if (request.rating) {
            card.appendChild(element('p', 'rating-result', `Your rating: ${ratingText(request.rating)}`));
        } else {
            const rating = element('div', 'rating-entry');
            rating.appendChild(element('strong', '', 'Rate the completed service:'));
            const stars = element('div', 'rating-buttons');
            for (let value = 1; value <= 5; value++) {
                const star = button('☆', 'rating-star', () => saveStudentRating(request.id, value));
                star.setAttribute('aria-label', `Rate ${value} out of 5`);
                stars.appendChild(star);
            }
            rating.appendChild(stars);
            card.appendChild(rating);
        }
        container.appendChild(card);
    });
}
function renderMessageLog(container, entries, type) {
    container.replaceChildren();
    if (!entries.length) return container.appendChild(element('p', 'empty-state', `No ${type === 'feedback' ? 'feedback' : 'contact requests'} yet.`));
    entries.forEach(entry => {
        const card = element('article', 'message-log-entry');
        const header = element('div', 'message-log-header');
        const heading = type === 'feedback' ? `${entry.rating}/5 star feedback` : `${entry.name} · ${entry.email}`;
        header.appendChild(element('strong', '', heading));
        card.append(header, element('p', 'message-log-text', entry.message),
            element('small', 'message-log-date', new Date(entry.submittedAt).toLocaleString()));
        container.appendChild(card);
    });
}
function renderAdminLogs() {
    const logs = readLogs();
    renderMessageLog($('feedback-log'), logs.feedback, 'feedback');
    renderMessageLog($('contact-log'), logs.contacts, 'contact');
}
function clearMessageLogs() {
    if (!confirm('Clear all service feedback and contact requests? This cannot be undone.')) return;
    try {
        saveValue(STORAGE_KEYS.messageLogs, { feedback: [], contacts: [] });
        renderAdminLogs();
        message($('message-log-status'), 'All feedback and contact logs have been cleared.');
    } catch (error) { message($('message-log-status'), error.message || 'Unable to clear the logs.', true); }
}
function saveStudentRating(requestId, rating) {
    try {
        const requests = readList(STORAGE_KEYS.requests);
        const request = requests.find(item => item.id === requestId);
        const user = readValue(STORAGE_KEYS.activeUser, null);
        if (!request || !user || request.status !== 'completed' || request.rating ||
            emailKey(request.studentEmail) !== emailKey(user.email)) return;
        request.rating = rating;
        request.ratedAt = Date.now();
        saveValue(STORAGE_KEYS.requests, requests);
        renderStudentRequests(user.email);
    } catch (error) { alert(error.message || 'Unable to save your rating.'); }
}
function renderAdminRequests() {
    const requests = readList(STORAGE_KEYS.requests);
    const pending = $('admin-pending');
    const completed = $('admin-completed');
    pending.replaceChildren();
    completed.replaceChildren();
    const open = requests.filter(item => item.status !== 'completed');
    const done = requests.filter(item => item.status === 'completed');
    if (!open.length) pending.appendChild(element('p', 'empty-state', 'There are no pending requests.'));
    if (!done.length) completed.appendChild(element('p', 'empty-state', 'There are no completed requests yet.'));
    open.forEach(request => {
        const card = requestCard(request, true);
        card.appendChild(button('Open request details', 'secondary-button', () => showAdminDetail(request.id)));
        pending.appendChild(card);
    });
    done.forEach(request => {
        const card = requestCard(request, true);
        const rating = request.rating ? `Student rating: ${ratingText(request.rating)}` : 'Student has not rated this request yet.';
        card.append(element('p', 'rating-result', rating),
            button('View completed request', 'secondary-button', () => showAdminDetail(request.id)));
        completed.appendChild(card);
    });
    if (selectedRequestId && requests.some(item => item.id === selectedRequestId)) showAdminDetail(selectedRequestId);
    else hide($('admin-detail'), true);
}
function showAdminDetail(requestId) {
    selectedRequestId = requestId;
    let request;
    try { request = readList(STORAGE_KEYS.requests).find(item => item.id === requestId); }
    catch (error) { alert(error.message || 'Unable to open this request.'); return; }
    const detail = $('admin-detail');
    if (!request || !detail) return;
    detail.replaceChildren(element('h3', '', `Request details · ${request.id}`));
    const rows = [['Student', request.studentName], ['Student email', request.studentEmail],
        ['Category', request.category], ['Room', request.room], ['Description', request.description],
        ['Submitted', new Date(request.createdAt).toLocaleString()]];
    const list = element('dl', 'detail-list');
    rows.forEach(([term, value]) => list.append(element('dt', '', term), element('dd', '', value)));
    detail.appendChild(list);
    if (request.status !== 'completed') {
        const timeline = element('form', 'inline-form');
        timeline.innerHTML = '<label for="timeline-date">Expected completion date</label><input id="timeline-date" type="date" required><button type="submit">Assign timeline</button>';
        const date = timeline.querySelector('input');
        date.value = request.timelineDate || '';
        date.min = dateValue();
        timeline.addEventListener('submit', event => {
            event.preventDefault(); updateRequest(request.id, item => { item.timelineDate = date.value; });
        });
        detail.appendChild(timeline);
        const otp = element('form', 'inline-form');
        otp.innerHTML = '<label for="close-otp">Student verification OTP</label><input id="close-otp" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" required><button type="submit">Verify OTP &amp; close request</button>';
        otp.addEventListener('submit', event => {
            event.preventDefault();
            if (otp.querySelector('input').value.trim() !== request.otp)
                return message(detail.querySelector('.detail-message'), 'That OTP does not match. The request remains pending.', true);
            updateRequest(request.id, item => { item.status = 'completed'; item.completedAt = Date.now(); });
        });
        detail.appendChild(otp);
    } else {
        detail.append(
            element('p', 'completion-note', `Completed ${new Date(request.completedAt).toLocaleString()}.`),
            element('p', 'rating-result', request.rating ? `Student rating: ${ratingText(request.rating)}` : 'Student has not rated this request yet.')
        );
    }
    detail.appendChild(element('p', 'form-message detail-message'));
    detail.appendChild(button('Close details', 'secondary-button', () => { selectedRequestId = null; hide(detail, true); }));
    hide(detail, false);
    detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function updateRequest(requestId, change) {
    try {
        const requests = readList(STORAGE_KEYS.requests);
        const request = requests.find(item => item.id === requestId);
        if (!request) throw new Error('This request could not be found.');
        change(request);
        saveValue(STORAGE_KEYS.requests, requests);
        renderAdminRequests();
    } catch (error) { alert(error.message || 'Unable to update the request.'); }
}
function setupMainApp() {
    const authForm = $('authForm');
    if (!authForm) return;
    const block = $('auth-block');
    const tower = $('auth-tower');
    const updateTowers = () => {
        tower.replaceChildren(new Option(block.value ? 'Choose a tower' : 'Choose a block first', ''));
        if (['A', 'B'].includes(block.value)) {
            for (let n = 1; n <= 5; n++) tower.add(new Option(`${block.value}${n}`, `${block.value}${n}`));
            tower.disabled = false;
        } else tower.disabled = true;
    };
    block.addEventListener('change', updateTowers);
    updateTowers();
    $('login-role').addEventListener('change', () => {
        message($('auth-message'), '');
        updateAuthFields();
    });
    document.querySelectorAll('.mode-button').forEach(node =>
        node.addEventListener('click', () => setStudentAuthMode(node.dataset.mode)));
    authForm.addEventListener('submit', handleAuthSubmit);
    $('nav-logout').addEventListener('click', logoutUser);
    $('dashboard-logout').addEventListener('click', logoutUser);
    $('clear-message-logs').addEventListener('click', clearMessageLogs);
    setStudentAuthMode('login');
    const description = $('req-desc');
    description.addEventListener('input', () => $('word-count').textContent = wordCount(description.value));
    $('requestForm').addEventListener('submit', event => {
        event.preventDefault();
        const status = $('request-message');
        message(status, '');
        let user;
        try { user = readValue(STORAGE_KEYS.activeUser, null); }
        catch (error) { message(status, error.message || 'Unable to read the active session.', true); return; }
        const category = $('req-cat').value;
        const block = user && typeof user.block === 'string' ? user.block : '';
        const towerValue = user && typeof user.tower === 'string' ? user.tower : '';
        const roomNumber = user && typeof user.roomNumber === 'string' ? user.roomNumber : '';
        const text = description.value.trim();
        const words = wordCount(text);
        if (!user || user.role !== 'student') {
            message(status, 'Sign in as a student before submitting a request.', true);
            return;
        }
        if (!ISSUE_CATEGORIES.includes(category) || !['A', 'B'].includes(block) ||
            !new RegExp(`^${block}[1-5]$`).test(towerValue) ||
            !/^[A-Za-z0-9]+$/.test(roomNumber) || !words || words > 200) {
            message(status, 'Your account must have a valid block, tower, and alphanumeric room number. Describe the issue in no more than 200 words.', true);
            return;
        }
        try {
            const requests = readList(STORAGE_KEYS.requests);
            requests.push({
                id: makeId('HST', requests), studentName: user.name, studentEmail: user.email,
                category, room: `Block ${block} - Tower ${towerValue} - Room ${roomNumber}`,
                roomNumber, block, tower: towerValue, description: text,
                otp: String(Math.floor(100000 + Math.random() * 900000)), status: 'pending',
                timelineDate: null, rating: null, createdAt: Date.now()
            });
            saveValue(STORAGE_KEYS.requests, requests);
            event.currentTarget.reset();
            $('word-count').textContent = '0';
            renderStudentRequests(user.email);
        } catch (error) {
            console.error('Unable to submit the maintenance request.', error);
            message(status, error.message || 'Unable to save the request in this browser.', true);
        }
    });
    try {
        const user = readValue(STORAGE_KEYS.activeUser, null);
        const valid = user && ((user.role === 'admin' && user.email === ADMIN_EMAIL) ||
            (user.role === 'student' && typeof user.name === 'string' && typeof user.email === 'string'));
        if (valid) renderDashboard(user);
        else {
            if (user) localStorage.removeItem(STORAGE_KEYS.activeUser);
            updateAuthFields();
        }
    } catch (error) {
        console.error('Unable to restore the saved session.', error);
        message($('auth-message'), error.message, true);
    }
}
function saveMessageForm(form, result, kind, readEntry, success, failure) {
    if (!form) return;
    form.addEventListener('submit', event => {
        event.preventDefault();
        const entry = readEntry();
        if (!entry) return;
        try {
            const logs = readLogs();
            logs[kind].push({ id: makeId('LOG', logs[kind]), ...entry, submittedAt: Date.now() });
            saveValue(STORAGE_KEYS.messageLogs, logs);
            form.reset();
            result.textContent = success;
            result.style.color = '#2ecc71';
        } catch (error) {
            result.textContent = error.message || failure;
            result.style.color = '#b42318';
        }
        result.style.display = 'block';
        setTimeout(() => { result.style.display = 'none'; }, 4000);
    });
}
function setupInfoForms() {
    saveMessageForm($('feedbackForm'), $('feedback-success'), 'feedback', () => {
        const rating = $('feedbackForm').querySelector('input[name="rating"]:checked');
        const text = $('fb-text').value.trim();
        return rating && text ? { rating: Number(rating.value), message: text } : null;
    }, 'Thank you for your valuable feedback!', 'Unable to save your feedback in this browser.');
    saveMessageForm($('queryForm'), $('query-success'), 'contacts', () => {
        const name = $('q-name').value.trim(), email = $('q-email').value.trim(), text = $('q-msg').value.trim();
        return name && email && text ? { name, email, message: text } : null;
    }, 'Your query has been submitted successfully!', 'Unable to save your query in this browser.');
    const user = readValue(STORAGE_KEYS.activeUser, null);
    if (user && !$('view-home')) {
        hide($('nav-dashboard'), false);
        hide($('nav-logout'), false);
    }
}
document.addEventListener('DOMContentLoaded', () => {
    try {
        setupMainApp();
        setupInfoForms();
    } catch (error) {
        console.error('Unable to initialize Hostify.', error);
        if ($('auth-message')) message($('auth-message'), error.message || 'Unable to initialize this page.', true);
    }
});
