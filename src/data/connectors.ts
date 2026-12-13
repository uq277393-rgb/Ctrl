import type { ToolItem } from '../types';

export const REMOTE_CONTROL_TOOLS: ToolItem[] = [
  {
    id: 'chrome-rdp',
    name: 'Chrome Remote Desktop',
    url: 'https://remotedesktop.google.com/access',
    domain: 'remotedesktop.google.com',
    description:
      'Control your Windows, Mac, or Linux desktop screen directly from any browser or phone.',
    accentColor: '#00E5FF',
    group: 'remote',
  },
  {
    id: 'airdroid',
    name: 'AirDroid Web',
    url: 'https://web.airdroid.com',
    domain: 'web.airdroid.com',
    description:
      'Manage Android phone files, SMS, notifications, and screen mirroring from the web.',
    accentColor: '#10B981',
    group: 'remote',
  },
  {
    id: 'find-device',
    name: 'Find My Device',
    url: 'https://www.google.com/android/find/',
    domain: 'google.com/android/find',
    description:
      'Locate, ring, lock, or secure your Android phone and Wear devices remotely.',
    accentColor: '#3B82F6',
    group: 'remote',
  },
  {
    id: 'tailscale',
    name: 'Tailscale',
    url: 'https://login.tailscale.com/admin/machines',
    domain: 'tailscale.com',
    description:
      'Private encrypted mesh VPN connecting your phone, laptop, and home servers anywhere.',
    accentColor: '#7B61FF',
    group: 'remote',
  },
  {
    id: 'rustdesk',
    name: 'RustDesk',
    url: 'https://rustdesk.com',
    domain: 'rustdesk.com',
    description:
      'Open-source cross-platform remote desktop control for PC, macOS, Linux, and Android.',
    accentColor: '#00E5FF',
    group: 'remote',
  },
  {
    id: 'kdeconnect',
    name: 'KDE Connect',
    url: 'https://kdeconnect.kde.org',
    domain: 'kdeconnect.kde.org',
    description:
      'Sync clipboard, media controls, battery alerts, and commands between mobile and PC.',
    accentColor: '#38BDF8',
    group: 'remote',
  },
];

export const TOOLS_LIST: ToolItem[] = [
  {
    id: 'tryhackme',
    name: 'TryHackMe',
    url: 'https://tryhackme.com',
    domain: 'tryhackme.com',
    description:
      'Guided hands-on cybersecurity rooms and browser-based attack boxes.',
    accentColor: '#00E5FF',
    group: 'cyber',
  },
  {
    id: 'hackthebox',
    name: 'Hack The Box',
    url: 'https://www.hackthebox.com',
    domain: 'hackthebox.com',
    description:
      'Realistic penetration testing labs, machines, and defensive challenges.',
    accentColor: '#9FEF00',
    group: 'cyber',
  },
  {
    id: 'owasp',
    name: 'OWASP',
    url: 'https://owasp.org',
    domain: 'owasp.org',
    description:
      'Open web security standards, Top 10 risks, and secure coding cheat sheets.',
    accentColor: '#7B61FF',
    group: 'cyber',
  },
  {
    id: 'kali',
    name: 'Kali Linux',
    url: 'https://www.kali.org',
    domain: 'kali.org',
    description:
      'Official documentation and tools index for security auditing.',
    accentColor: '#00E5FF',
    group: 'cyber',
  },
  {
    id: 'virustotal',
    name: 'VirusTotal',
    url: 'https://www.virustotal.com',
    domain: 'virustotal.com',
    description:
      'Inspect suspicious hashes, domains, IPs, and files across security engines.',
    accentColor: '#394EFF',
    group: 'cyber',
  },
  {
    id: 'shodan',
    name: 'Shodan',
    url: 'https://www.shodan.io',
    domain: 'shodan.io',
    description:
      'Discover internet-exposed services, banners, and attack surfaces.',
    accentColor: '#FF5A5F',
    group: 'cyber',
  },
  {
    id: 'cyberchef',
    name: 'CyberChef',
    url: 'https://gchq.github.io/CyberChef/',
    domain: 'gchq.github.io/CyberChef',
    description:
      'Decode Base64, hex, XOR, hashes, and regex payloads in your browser.',
    accentColor: '#00E5FF',
    group: 'cyber',
  },
  {
    id: 'mitre',
    name: 'MITRE ATT&CK',
    url: 'https://attack.mitre.org',
    domain: 'attack.mitre.org',
    description:
      'Global knowledge base of adversary tactics, techniques, and mitigations.',
    accentColor: '#7B61FF',
    group: 'cyber',
  },
];
