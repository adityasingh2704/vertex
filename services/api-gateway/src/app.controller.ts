import { Controller, Get, Res } from '@nestjs/common';
import { Response } from 'express';

@Controller()
export class AppController {
  @Get()
  getHome(@Res() res: Response) {
    return this.renderSwaggerHub(res);
  }

  @Get('docs')
  getDocs(@Res() res: Response) {
    return this.renderSwaggerHub(res);
  }

  private renderSwaggerHub(res: Response) {
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Xe-Recruiters API Gateway — Swagger Documentation Hub</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --surface: #0f172a;
      --surface-border: #1e293b;
      --primary: #6366f1;
      --primary-light: #818cf8;
      --primary-glow: rgba(99, 102, 241, 0.25);
      --accent: #06b6d4;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --success: #10b981;
      --warning: #f59e0b;
      --danger: #ef4444;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      background: var(--bg);
      color: var(--text);
      display: flex;
      flex-direction: column;
      height: 100vh;
      overflow: hidden;
    }

    header {
      background: rgba(15, 23, 42, 0.85);
      backdrop-filter: blur(16px);
      border-bottom: 1px solid var(--surface-border);
      padding: 12px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      z-index: 50;
      flex-shrink: 0;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .logo-badge {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: linear-gradient(135deg, #6366f1, #06b6d4);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
      box-shadow: 0 0 20px var(--primary-glow);
    }

    .brand-text h1 {
      font-size: 17px;
      font-weight: 700;
      letter-spacing: -0.02em;
      background: linear-gradient(to right, #ffffff, #94a3b8);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }

    .brand-text p {
      font-size: 11px;
      color: var(--text-muted);
      font-family: 'JetBrains Mono', monospace;
    }

    .service-nav {
      display: flex;
      align-items: center;
      gap: 6px;
      background: #0b1120;
      padding: 4px;
      border-radius: 12px;
      border: 1px solid var(--surface-border);
    }

    .tab-btn {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 14px;
      background: transparent;
      border: none;
      color: var(--text-muted);
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
      border-radius: 8px;
      cursor: pointer;
      transition: all 0.2s ease;
      position: relative;
    }

    .tab-btn:hover {
      color: var(--text);
      background: rgba(255, 255, 255, 0.04);
    }

    .tab-btn.active {
      background: var(--primary);
      color: #ffffff;
      box-shadow: 0 4px 12px var(--primary-glow);
    }

    .status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--warning);
      transition: background 0.3s;
    }

    .status-dot.online {
      background: var(--success);
      box-shadow: 0 0 8px rgba(16, 185, 129, 0.6);
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 13px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      text-decoration: none;
      transition: all 0.2s;
      cursor: pointer;
      border: 1px solid transparent;
    }

    .btn-secondary {
      background: #1e293b;
      color: #f1f5f9;
      border-color: #334155;
    }

    .btn-secondary:hover {
      background: #334155;
      color: #ffffff;
    }

    .btn-primary {
      background: linear-gradient(135deg, #6366f1, #4f46e5);
      color: #ffffff;
    }

    .btn-primary:hover {
      opacity: 0.9;
    }

    .main-container {
      display: flex;
      flex: 1;
      height: calc(100vh - 65px);
      position: relative;
    }

    .sidebar {
      width: 320px;
      background: var(--surface);
      border-right: 1px solid var(--surface-border);
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      overflow-y: auto;
      flex-shrink: 0;
    }

    .section-title {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted);
      font-weight: 700;
      margin-bottom: 8px;
    }

    .info-card {
      background: #090d16;
      border: 1px solid var(--surface-border);
      border-radius: 10px;
      padding: 12px;
    }

    .info-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 6px 0;
      font-size: 12px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.04);
    }

    .info-row:last-child {
      border-bottom: none;
    }

    .info-label {
      color: var(--text-muted);
    }

    .info-value {
      font-family: 'JetBrains Mono', monospace;
      font-weight: 500;
      color: var(--accent);
    }

    .service-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .service-card {
      padding: 10px 12px;
      background: #090d16;
      border: 1px solid var(--surface-border);
      border-radius: 8px;
      cursor: pointer;
      transition: all 0.2s;
    }

    .service-card:hover {
      border-color: var(--primary);
      transform: translateY(-1px);
    }

    .service-card.selected {
      border-color: var(--primary);
      background: rgba(99, 102, 241, 0.08);
    }

    .service-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 4px;
    }

    .service-name {
      font-size: 13px;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .service-port {
      font-family: 'JetBrains Mono', monospace;
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 4px;
      background: #1e293b;
      color: #94a3b8;
    }

    .service-route {
      font-family: 'JetBrains Mono', monospace;
      font-size: 11px;
      color: var(--text-muted);
    }

    .iframe-wrapper {
      flex: 1;
      height: 100%;
      position: relative;
      background: #ffffff;
    }

    iframe {
      width: 100%;
      height: 100%;
      border: none;
      display: block;
    }

    .account-badge {
      display: block;
      font-size: 11px;
      font-family: 'JetBrains Mono', monospace;
      background: #090d16;
      padding: 6px 8px;
      border-radius: 6px;
      margin-top: 4px;
      color: #cbd5e1;
      border: 1px solid rgba(255, 255, 255, 0.05);
    }
  </style>
</head>
<body>

  <header>
    <div class="brand">
      <div class="logo-badge">⚡</div>
      <div class="brand-text">
        <h1>Xe-Recruiters API Gateway</h1>
        <p>Unified Swagger API Hub • Port 3006</p>
      </div>
    </div>

    <nav class="service-nav">
      <button class="tab-btn active" data-service="auth" onclick="selectService('auth')">
        <span class="status-dot" id="dot-auth"></span>
        🔐 Auth
      </button>
      <button class="tab-btn" data-service="tenant" onclick="selectService('tenant')">
        <span class="status-dot" id="dot-tenant"></span>
        🏢 Tenant
      </button>
      <button class="tab-btn" data-service="user" onclick="selectService('user')">
        <span class="status-dot" id="dot-user"></span>
        👤 User
      </button>
      <button class="tab-btn" data-service="exam" onclick="selectService('exam')">
        <span class="status-dot" id="dot-exam"></span>
        📝 Exam
      </button>
      <button class="tab-btn" data-service="question" onclick="selectService('question')">
        <span class="status-dot" id="dot-question"></span>
        📚 Question Bank
      </button>
    </nav>

    <div class="header-actions">
      <a id="btn-standalone" href="http://localhost:3001/docs" target="_blank" class="btn btn-secondary">
        ↗ Open Standalone
      </a>
      <a id="btn-spec" href="http://localhost:3001/docs-json" target="_blank" class="btn btn-secondary">
        { } OpenAPI JSON
      </a>
      <a href="http://localhost:3000" target="_blank" class="btn btn-primary">
        🌐 Open Web Portal (Port 3000)
      </a>
    </div>
  </header>

  <div class="main-container">
    <aside class="sidebar">
      <div>
        <div class="section-title">Active Service Info</div>
        <div class="info-card">
          <div class="info-row">
            <span class="info-label">Service</span>
            <span class="info-value" id="info-name">Auth Service</span>
          </div>
          <div class="info-row">
            <span class="info-label">Direct Port</span>
            <span class="info-value" id="info-port">3001</span>
          </div>
          <div class="info-row">
            <span class="info-label">Gateway Path</span>
            <span class="info-value" id="info-path">/api/v1/auth/*</span>
          </div>
          <div class="info-row">
            <span class="info-label">Health Status</span>
            <span class="info-value" id="info-health" style="color: var(--warning);">Checking...</span>
          </div>
        </div>
      </div>

      <div>
        <div class="section-title">All Microservices</div>
        <div class="service-list">
          <div class="service-card selected" id="card-auth" onclick="selectService('auth')">
            <div class="service-card-top">
              <span class="service-name">🔐 Auth Service</span>
              <span class="service-port">:3001</span>
            </div>
            <div class="service-route">/api/v1/auth</div>
          </div>
          <div class="service-card" id="card-tenant" onclick="selectService('tenant')">
            <div class="service-card-top">
              <span class="service-name">🏢 Tenant Service</span>
              <span class="service-port">:3002</span>
            </div>
            <div class="service-route">/api/v1/tenants</div>
          </div>
          <div class="service-card" id="card-user" onclick="selectService('user')">
            <div class="service-card-top">
              <span class="service-name">👤 User Service</span>
              <span class="service-port">:3003</span>
            </div>
            <div class="service-route">/api/v1/users</div>
          </div>
          <div class="service-card" id="card-exam" onclick="selectService('exam')">
            <div class="service-card-top">
              <span class="service-name">📝 Exam Service</span>
              <span class="service-port">:3004</span>
            </div>
            <div class="service-route">/api/v1/exams, /code-execution</div>
          </div>
          <div class="service-card" id="card-question" onclick="selectService('question')">
            <div class="service-card-top">
              <span class="service-name">📚 Question Bank</span>
              <span class="service-port">:3005</span>
            </div>
            <div class="service-route">/api/v1/questions</div>
          </div>
        </div>
      </div>

      <div>
        <div class="section-title">Test Credentials (Pass: Admin@123)</div>
        <div class="info-card">
          <span class="account-badge">🛡️ admin@acme.edu (Admin)</span>
          <span class="account-badge">🎓 teacher@acme.edu (Teacher)</span>
          <span class="account-badge">👁️ proctor@acme.edu (Proctor)</span>
          <span class="account-badge">🧑‍🎓 john.doe@student.acme.edu</span>
        </div>
      </div>
    </aside>

    <main class="iframe-wrapper">
      <iframe id="swagger-frame" src="http://localhost:3001/docs" title="Swagger UI"></iframe>
    </main>
  </div>

  <script>
    const services = {
      auth: {
        name: 'Auth Service',
        port: 3001,
        path: '/api/v1/auth/*',
        docsUrl: 'http://localhost:3001/docs',
        specUrl: 'http://localhost:3001/docs-json',
        healthUrl: 'http://localhost:3001/api/v1/health'
      },
      tenant: {
        name: 'Tenant Service',
        port: 3002,
        path: '/api/v1/tenants/*',
        docsUrl: 'http://localhost:3002/docs',
        specUrl: 'http://localhost:3002/docs-json',
        healthUrl: 'http://localhost:3002/api/v1/health'
      },
      user: {
        name: 'User Service',
        port: 3003,
        path: '/api/v1/users/*',
        docsUrl: 'http://localhost:3003/docs',
        specUrl: 'http://localhost:3003/docs-json',
        healthUrl: 'http://localhost:3003/api/v1/health'
      },
      exam: {
        name: 'Exam Service',
        port: 3004,
        path: '/api/v1/exams/*, /code-execution/*',
        docsUrl: 'http://localhost:3004/docs',
        specUrl: 'http://localhost:3004/docs-json',
        healthUrl: 'http://localhost:3004/api/v1/health'
      },
      question: {
        name: 'Question Bank Service',
        port: 3005,
        path: '/api/v1/questions/*',
        docsUrl: 'http://localhost:3005/docs',
        specUrl: 'http://localhost:3005/docs-json',
        healthUrl: 'http://localhost:3005/api/v1/health'
      }
    };

    let currentServiceKey = 'auth';

    function selectService(key) {
      currentServiceKey = key;
      const s = services[key];

      document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.service === key);
      });

      document.querySelectorAll('.service-card').forEach(c => {
        c.classList.toggle('selected', c.id === 'card-' + key);
      });

      document.getElementById('info-name').textContent = s.name;
      document.getElementById('info-port').textContent = s.port;
      document.getElementById('info-path').textContent = s.path;
      document.getElementById('btn-standalone').href = s.docsUrl;
      document.getElementById('btn-spec').href = s.specUrl;
      document.getElementById('swagger-frame').src = s.docsUrl;
    }

    async function checkHealth() {
      for (const [key, s] of Object.entries(services)) {
        const dot = document.getElementById('dot-' + key);
        try {
          const res = await fetch(s.healthUrl, { mode: 'no-cors' });
          if (dot) dot.classList.add('online');
          if (key === currentServiceKey) {
            const h = document.getElementById('info-health');
            if (h) {
              h.textContent = 'ONLINE';
              h.style.color = 'var(--success)';
            }
          }
        } catch (e) {
          if (dot) dot.classList.remove('online');
          if (key === currentServiceKey) {
            const h = document.getElementById('info-health');
            if (h) {
              h.textContent = 'OFFLINE / STARTING';
              h.style.color = 'var(--danger)';
            }
          }
        }
      }
    }

    checkHealth();
    setInterval(checkHealth, 5000);
  </script>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html');
    return res.send(html);
  }
}
