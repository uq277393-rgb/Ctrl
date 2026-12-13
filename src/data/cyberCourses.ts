import type { CyberCourseModule } from '../types';

export const CYBER_COURSES: CyberCourseModule[] = [
  {
    id: 'network-security',
    moduleNumber: 1,
    title: 'Network Security & TCP/IP Fundamentals',
    level: 'Beginner',
    duration: '45 min',
    track: 'Foundations',
    summary:
      'Master how packets travel across networks, understand common ports and protocols, and inspect traffic with firewalls and packet analyzers.',
    keyConcepts: [
      {
        heading: 'The OSI & TCP/IP Layers',
        detail:
          'Security happens at every layer: Layer 3 (IP routing & ACLs), Layer 4 (TCP/UDP ports & stateful firewalls), and Layer 7 (HTTP/DNS application filtering).',
      },
      {
        heading: 'Essential Ports to Memorize',
        detail:
          '22 (SSH), 53 (DNS), 80 (HTTP), 443 (HTTPS), 445 (SMB), 3389 (RDP). Closing unused ports reduces your attack surface immediately.',
      },
      {
        heading: 'Three-Way Handshake & SYN Floods',
        detail:
          'TCP connects via SYN -> SYN-ACK -> ACK. Attackers abuse half-open connections in SYN flood DoS attacks unless SYN cookies and rate limits are enabled.',
      },
    ],
    commands: [
      {
        id: 'net-ss',
        command: 'ss -tulnp',
        purpose: 'List all active listening TCP/UDP ports and bound processes on Linux.',
        sampleOutput:
          'Netid State  Local Address:Port  Peer Address:Port Process\ntcp   LISTEN 0.0.0.0:22          0.0.0.0:*         users:(("sshd",pid=812,fd=3))\ntcp   LISTEN 127.0.0.1:5432      0.0.0.0:*         users:(("postgres",pid=1104,fd=5))',
      },
      {
        id: 'net-dig',
        command: 'dig +short example.com MX',
        purpose: 'Query DNS Mail Exchange records to inspect domain routing.',
        sampleOutput: '10 alt1.aspmx.l.google.com.\n20 alt2.aspmx.l.google.com.',
      },
    ],
    defenseChecklist: [
      'Enforce default-deny inbound firewall rules and allow only required ports.',
      'Segment sensitive databases onto internal VLANs inaccessible from the public internet.',
      'Enable DNSSEC and encrypted DNS (DoH/DoT) where supported.',
    ],
    quiz: [
      {
        id: 'q-net-1',
        question: 'Which port is used by default for encrypted SSH remote administration?',
        options: ['Port 21', 'Port 22', 'Port 23', 'Port 443'],
        correctIndex: 1,
        explanation:
          'SSH uses TCP port 22 by default, replacing unencrypted Telnet (port 23) and FTP (port 21).',
      },
      {
        id: 'q-net-2',
        question: 'What is the correct sequence of the TCP three-way handshake?',
        options: [
          'ACK -> SYN -> FIN',
          'SYN -> ACK -> RST',
          'SYN -> SYN-ACK -> ACK',
          'HELLO -> TLS -> DATA',
        ],
        correctIndex: 2,
        explanation:
          'A TCP session opens with the client sending SYN, the server replying SYN-ACK, and the client confirming with ACK.',
      },
    ],
  },
  {
    id: 'linux-cli-security',
    moduleNumber: 2,
    title: 'Linux & Command Line for Security',
    level: 'Beginner',
    duration: '50 min',
    track: 'Systems',
    summary:
      'Navigate Linux filesystems, audit file permissions, monitor running processes, and harden SSH access on production servers.',
    keyConcepts: [
      {
        heading: 'Least Privilege & File Permissions',
        detail:
          'Linux permissions control Read (4), Write (2), and Execute (1) for Owner, Group, and Others. Avoid 777 permissions; sensitive keys require 600.',
      },
      {
        heading: 'Process & Log Auditing',
        detail:
          'Security analysts inspect /var/log/auth.log for brute-force SSH attempts and use ps/top to spot unauthorized binaries running in /tmp.',
      },
      {
        heading: 'SSH Hardening',
        detail:
          'Disable root password login (PermitRootLogin no), require Ed25519 SSH keys, and protect login endpoints with Fail2Ban.',
      },
    ],
    commands: [
      {
        id: 'lin-find',
        command: 'find / -perm -4000 -type f 2>/dev/null',
        purpose: 'Locate SUID binaries that run with elevated owner privileges.',
        sampleOutput:
          '/usr/bin/sudo\n/usr/bin/passwd\n/usr/bin/chsh\n/usr/bin/newgrp',
      },
      {
        id: 'lin-chmod',
        command: 'chmod 600 ~/.ssh/id_ed25519',
        purpose: 'Restrict private SSH key access strictly to the file owner.',
        sampleOutput: '-rw------- 1 analyst analyst 411 Dec 11 10:15 /home/analyst/.ssh/id_ed25519',
      },
    ],
    defenseChecklist: [
      'Audit SUID/SGID binaries regularly for privilege escalation vectors.',
      'Disable PasswordAuthentication in /etc/ssh/sshd_config after configuring SSH keys.',
      'Apply unattended security updates for kernel and OpenSSL packages.',
    ],
    quiz: [
      {
        id: 'q-lin-1',
        question: 'Which permission mode allows only the owner to read and write a private key?',
        options: ['777', '755', '644', '600'],
        correctIndex: 3,
        explanation:
          '600 grants read (4) + write (2) to the owner only, and zero permissions to group or others.',
      },
      {
        id: 'q-lin-2',
        question: 'Where are authentication and SSH login events typically logged on Debian/Ubuntu?',
        options: [
          '/var/log/auth.log',
          '/etc/passwd',
          '/tmp/ssh.out',
          '/usr/bin/logs',
        ],
        correctIndex: 0,
        explanation:
          '/var/log/auth.log records sudo usage, PAM sessions, and failed or successful SSH logins.',
      },
    ],
  },
  {
    id: 'owasp-web-security',
    moduleNumber: 3,
    title: 'Web Application Security (OWASP Top 10)',
    level: 'Intermediate',
    duration: '60 min',
    track: 'AppSec',
    summary:
      'Understand how Broken Access Control, SQL Injection, XSS, and SSRF happen in modern web apps—and how to eliminate them in code.',
    keyConcepts: [
      {
        heading: 'Injection & Parameterized Queries',
        detail:
          'Never concatenate user input into SQL strings. Always use parameterized queries / prepared statements so the database treats input strictly as data.',
      },
      {
        heading: 'Cross-Site Scripting (XSS)',
        detail:
          'Reflected and Stored XSS let attackers run JavaScript in a victim’s browser. Escape output by default, avoid raw HTML injection, and deploy a strict CSP.',
      },
      {
        heading: 'Broken Access Control (IDOR)',
        detail:
          'Changing /api/orders/104 to /api/orders/105 must never leak another user’s record. Enforce ownership checks server-side on every single endpoint.',
      },
    ],
    commands: [
      {
        id: 'web-curl',
        command: 'curl -I https://example.com',
        purpose: 'Inspect HTTP response headers for HSTS, CSP, and X-Frame-Options.',
        sampleOutput:
          'HTTP/2 200\nstrict-transport-security: max-age=31536000; includeSubDomains\ncontent-security-policy: default-src \'self\'\nx-content-type-options: nosniff',
      },
      {
        id: 'web-sql',
        command: 'db.query("SELECT id, role FROM users WHERE email = $1", [email])',
        purpose: 'Safe parameterized SQL query preventing SQL injection.',
        sampleOutput: 'Prepared statement bound: $1 treated strictly as literal string value.',
      },
    ],
    defenseChecklist: [
      'Use prepared statements or ORM parameter binding for all database queries.',
      'Set HttpOnly, Secure, and SameSite flags on session cookies.',
      'Verify authorization server-side before returning or mutating any resource.',
    ],
    quiz: [
      {
        id: 'q-web-1',
        question: 'What is the most effective defense against SQL Injection?',
        options: [
          'Hiding the form with CSS',
          'Parameterized queries / prepared statements',
          'Base64 encoding user input',
          'Client-side JavaScript validation only',
        ],
        correctIndex: 1,
        explanation:
          'Parameterized queries separate SQL syntax from user-supplied data so input can never alter the query structure.',
      },
      {
        id: 'q-web-2',
        question: 'Which cookie flag prevents client-side JavaScript from reading a session token?',
        options: ['SameSite', 'Domain', 'HttpOnly', 'Max-Age'],
        correctIndex: 2,
        explanation:
          'HttpOnly blocks document.cookie access from JavaScript, limiting session theft via XSS.',
      },
    ],
  },
  {
    id: 'cryptography-hashing',
    moduleNumber: 4,
    title: 'Cryptography, Hashing & TLS',
    level: 'Intermediate',
    duration: '45 min',
    track: 'Cryptography',
    summary:
      'Differentiate encryption, hashing, and encoding; inspect TLS certificates; and learn why passwords require salted adaptive hashing.',
    keyConcepts: [
      {
        heading: 'Encoding vs Hashing vs Encryption',
        detail:
          'Encoding (Base64) is reversible without a key. Hashing (SHA-256, Argon2) is one-way. Encryption (AES-256-GCM, RSA) is reversible only with the secret key.',
      },
      {
        heading: 'Password Storage Standards',
        detail:
          'Fast hashes like MD5 or raw SHA-256 can be cracked at billions of guesses per second. Always store passwords using Argon2id or bcrypt with unique per-user salts.',
      },
      {
        heading: 'TLS 1.3 Transport Security',
        detail:
          'TLS combines asymmetric key exchange (ECDHE) to safely agree on a session key, then switches to fast symmetric authenticated encryption (AES-GCM/ChaCha20).',
      },
    ],
    commands: [
      {
        id: 'cry-sha',
        command: 'sha256sum kali-linux-installer.iso',
        purpose: 'Verify file integrity against an official published SHA-256 checksum.',
        sampleOutput:
          '7f9c4e2b81a0d63a91c4e08a53f74d2c6f89b0e12d4a1c3f8b7e6d5a4c3b2a10  kali-linux-installer.iso',
      },
      {
        id: 'cry-tls',
        command: 'openssl s_client -connect example.com:443 -tls1_3',
        purpose: 'Verify TLS 1.3 handshake and inspect the server certificate chain.',
        sampleOutput:
          'Protocol  : TLSv1.3\nCipher    : TLS_AES_256_GCM_SHA384\nVerify return code: 0 (ok)',
      },
    ],
    defenseChecklist: [
      'Use Argon2id or bcrypt for password storage—never MD5, SHA-1, or unsalted SHA-256.',
      'Enforce TLS 1.2+ with modern AEAD ciphers and automated certificate renewal.',
      'Never hardcode symmetric keys or JWT secrets in frontend code.',
    ],
    quiz: [
      {
        id: 'q-cry-1',
        question: 'Which statement accurately describes Base64?',
        options: [
          'It is military-grade encryption',
          'It is a one-way cryptographic hash',
          'It is reversible encoding, not security',
          'It requires a 256-bit private key',
        ],
        correctIndex: 2,
        explanation:
          'Base64 simply represents binary data as ASCII text and can be decoded by anyone without a key.',
      },
      {
        id: 'q-cry-2',
        question: 'Which algorithm is recommended for hashing user passwords?',
        options: ['Argon2id', 'MD5', 'CRC32', 'ROT13'],
        correctIndex: 0,
        explanation:
          'Argon2id is memory-hard and salted, resisting GPU/ASIC brute-force cracking.',
      },
    ],
  },
  {
    id: 'ethical-hacking-recon',
    moduleNumber: 5,
    title: 'Ethical Hacking & Reconnaissance',
    level: 'Intermediate',
    duration: '55 min',
    track: 'Offensive Security',
    summary:
      'Follow the structured penetration testing lifecycle: authorization, passive OSINT, active port discovery, enumeration, and responsible reporting.',
    keyConcepts: [
      {
        heading: 'Rules of Engagement First',
        detail:
          'Authorized testing always starts with written scope and permission. Never scan or test assets you do not own or lack explicit authorization to assess.',
      },
      {
        heading: 'Passive vs Active Recon',
        detail:
          'Passive recon gathers public OSINT (WHOIS, certificate transparency, DNS) without touching target servers. Active recon probes ports and service banners directly.',
      },
      {
        heading: 'Service Enumeration',
        detail:
          'Identifying exact software versions (e.g., OpenSSH 8.9, nginx 1.24) lets defenders and pentesters map known CVEs and misconfigurations accurately.',
      },
    ],
    commands: [
      {
        id: 'eh-nmap',
        command: 'nmap -sV -sC -oN scan_report.txt 10.10.10.5',
        purpose: 'Run authorized service version detection and default safe scripts.',
        sampleOutput:
          'PORT   STATE SERVICE VERSION\n22/tcp open  ssh     OpenSSH 8.9p1 Ubuntu\n80/tcp open  http    nginx 1.24.0',
      },
      {
        id: 'eh-gobuster',
        command: 'gobuster dir -u http://lab.local -w common.txt',
        purpose: 'Discover hidden directories and exposed admin paths in a lab target.',
        sampleOutput:
          '/assets (Status: 301)\n/login (Status: 200)\n/robots.txt (Status: 200)',
      },
    ],
    defenseChecklist: [
      'Disable directory indexing and remove unused staging endpoints from production.',
      'Monitor for rapid port sweep patterns with IDS/IPS and rate limiting.',
      'Document every finding with clear reproduction steps, impact, and remediation.',
    ],
    quiz: [
      {
        id: 'q-eh-1',
        question: 'What is required before starting any penetration test?',
        options: [
          'A fast VPN',
          'Written authorization and defined scope',
          'Exploit scripts',
          'Root access to the target',
        ],
        correctIndex: 1,
        explanation:
          'Written authorization and clear Rules of Engagement legally and ethically define what systems may be tested.',
      },
      {
        id: 'q-eh-2',
        question: 'In Nmap, what does the -sV flag enable?',
        options: [
          'Stealth VPN mode',
          'Service and version detection',
          'Virtual machine creation',
          'Vulnerability auto-patching',
        ],
        correctIndex: 1,
        explanation:
          '-sV probes open ports to determine the exact running service and software version.',
      },
    ],
  },
  {
    id: 'soc-incident-response',
    moduleNumber: 6,
    title: 'SOC Operations & Incident Response',
    level: 'Advanced',
    duration: '65 min',
    track: 'Blue Team',
    summary:
      'Detect intrusions early, triage phishing alerts, correlate SIEM events with MITRE ATT&CK, and contain active security incidents.',
    keyConcepts: [
      {
        heading: 'The Incident Response Lifecycle',
        detail:
          'NIST SP 800-61 defines 4 stages: Preparation -> Detection & Analysis -> Containment, Eradication & Recovery -> Post-Incident Lessons Learned.',
      },
      {
        heading: 'Phishing & Email Header Triage',
        detail:
          'Check SPF, DKIM, and DMARC alignment alongside Return-Path mismatches and newly registered lookalike domains before users click malicious links.',
      },
      {
        heading: 'MITRE ATT&CK Mapping',
        detail:
          'Mapping alerts to tactics like Initial Access, Persistence, and Credential Dumping helps SOC teams spot multi-stage attacker behavior rather than isolated noise.',
      },
    ],
    commands: [
      {
        id: 'soc-grep',
        command: 'grep "Failed password" /var/log/auth.log | awk \'{print $11}\' | sort | uniq -c | sort -nr',
        purpose: 'Rank top source IP addresses generating failed SSH login attempts.',
        sampleOutput:
          '  418 198.51.100.42\n   64 203.0.113.19\n    3 10.0.4.15',
      },
      {
        id: 'soc-hash',
        command: 'file suspicious_invoice.pdf.exe',
        purpose: 'Inspect actual binary magic bytes rather than trusting double file extensions.',
        sampleOutput:
          'suspicious_invoice.pdf.exe: PE32+ executable (GUI) x86-64, for MS Windows',
      },
    ],
    defenseChecklist: [
      'Centralize firewall, endpoint, and auth logs into a SIEM with synced NTP timestamps.',
      'Isolate compromised hosts from the network before wiping or re-imaging.',
      'Rotate exposed credentials and revoke active tokens immediately after containment.',
    ],
    quiz: [
      {
        id: 'q-soc-1',
        question: 'Which step comes immediately after Detection & Analysis during an active breach?',
        options: [
          'Containment, Eradication & Recovery',
          'Deleting all server logs',
          'Publishing an open blog post',
          'Upgrading CSS frameworks',
        ],
        correctIndex: 0,
        explanation:
          'Containment stops the attacker from spreading laterally before eradication and clean recovery.',
      },
      {
        id: 'q-soc-2',
        question: 'Why inspect a file with the `file` command instead of trusting its `.pdf` name?',
        options: [
          'It compresses the file',
          'It checks magic bytes to reveal true file type',
          'It uploads the file to cloud storage',
          'It automatically decrypts ransomware',
        ],
        correctIndex: 1,
        explanation:
          'Attackers often use double extensions; magic byte inspection reveals the true executable format.',
      },
    ],
  },
];
