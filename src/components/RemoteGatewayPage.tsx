import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Terminal,
  Cpu,
  Wifi,
  Play,
  Square,
  Trash2,
  Send,
  Plus,
  Copy,
  Check,
  Radio,
  Power,
} from 'lucide-react';
import { useLocalStorage } from '../hooks/useLocalStorage';

interface RemoteGatewayPageProps {
  sessionKey: string;
  operatorName: string;
  getUserToken: () => Promise<string | null>;
  onAuditEvent?: (action: string, detail: string) => void;
}

interface SshProfile {
  id: string;
  label: string;
  host: string;
  port: number;
  username: string;
}

interface IotDeviceCard {
  id: string;
  name: string;
  brokerUrl: string;
  stateTopic: string;
  commandTopic: string;
  onPayload: string;
  offPayload: string;
}

interface MqttFeedItem {
  id: string;
  topic: string;
  payload: string;
  qos: number;
  retain: boolean;
  receivedAt: string;
}

function stripAnsi(text: string): string {
  // Strip standard CSI/OSC terminal escape sequences for clean display
  // eslint-disable-next-line no-control-regex
  return text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07|\r/g, '');
}

const QUICK_SSH_CMDS = [
  { label: 'System Info', cmd: 'uname -a' },
  { label: 'Uptime', cmd: 'uptime' },
  { label: 'Disk Space', cmd: 'df -h' },
  { label: 'Memory', cmd: 'free -m' },
  { label: 'Top Processes', cmd: 'ps aux | head -n 12' },
];

export const RemoteGatewayPage: React.FC<RemoteGatewayPageProps> = ({
  sessionKey,
  operatorName,
  getUserToken,
  onAuditEvent,
}) => {
  const [gatewayMode, setGatewayMode] = useState<'ssh' | 'iot'>('ssh');

  // Shared authenticated WebSocket ref for SSH & MQTT sessions
  const wsRef = useRef<WebSocket | null>(null);
  const [wsReady, setWsReady] = useState(false);

  // --- WEB-SSH STATE ---
  const [sshProfiles, setSshProfiles] = useLocalStorage<SshProfile[]>(
    'ctrl_ssh_profiles',
    []
  );
  const [sshLabel, setSshLabel] = useState('');
  const [sshHost, setSshHost] = useState('');
  const [sshPort, setSshPort] = useState(22);
  const [sshUser, setSshUser] = useState('root');
  const [sshAuthType, setSshAuthType] = useState<'password' | 'key'>('password');
  const [sshPassword, setSshPassword] = useState('');
  const [sshPrivateKey, setSshPrivateKey] = useState('');
  const [sshStatus, setSshStatus] = useState<
    'disconnected' | 'connecting' | 'connected'
  >('disconnected');
  const [sshStatusMsg, setSshStatusMsg] = useState('');
  const [sshOutput, setSshOutput] = useState('');
  const [sshCmdInput, setSshCmdInput] = useState('');
  const [copiedOutput, setCopiedOutput] = useState(false);
  const terminalEndRef = useRef<HTMLDivElement>(null);

  // --- MQTT IOT STATE ---
  const [iotDevices, setIotDevices] = useLocalStorage<IotDeviceCard[]>(
    'ctrl_iot_devices',
    []
  );
  const [brokerUrl, setBrokerUrl] = useState('mqtts://broker.hivemq.com:8883');
  const [mqttUser, setMqttUser] = useState('');
  const [mqttPass, setMqttPass] = useState('');
  const [mqttStatus, setMqttStatus] = useState<
    'disconnected' | 'connecting' | 'connected'
  >('disconnected');
  const [mqttStatusMsg, setMqttStatusMsg] = useState('');
  const [subTopic, setSubTopic] = useState('ctrl/iot/#');
  const [subscribedTopics, setSubscribedTopics] = useState<string[]>([]);
  const [pubTopic, setPubTopic] = useState('ctrl/iot/switch-1/cmd');
  const [pubPayload, setPubPayload] = useState('ON');
  const [pubRetain, setPubRetain] = useState(false);
  const [mqttMessages, setMqttMessages] = useState<MqttFeedItem[]>([]);

  // Save IoT device preset inputs
  const [showAddIot, setShowAddIot] = useState(false);
  const [iotName, setIotName] = useState('');
  const [iotStateTopic, setIotStateTopic] = useState('ctrl/iot/switch-1/state');
  const [iotCmdTopic, setIotCmdTopic] = useState('ctrl/iot/switch-1/cmd');
  const [iotOnVal, setIotOnVal] = useState('ON');
  const [iotOffVal, setIotOffVal] = useState('OFF');

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [sshOutput]);

  const ensureAuthenticatedSocket = useCallback(async (): Promise<WebSocket> => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && wsReady) {
      return wsRef.current;
    }

    if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) {
      wsRef.current.close();
    }

    const token = await getUserToken();
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      const timeout = window.setTimeout(() => {
        reject(new Error('WebSocket authentication timed out.'));
      }, 8000);

      ws.addEventListener('open', () => {
        ws.send(
          JSON.stringify({
            type: 'workspace-auth',
            token: token || undefined,
            sessionKey,
          })
        );
      });

      ws.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            data?: string;
            host?: string;
            username?: string;
            reason?: string;
            error?: string;
            brokerUrl?: string;
            topic?: string;
            payload?: string;
            qos?: number;
            retain?: boolean;
            receivedAt?: string;
            ok?: boolean;
          };

          if (msg.type === 'ws:ready') {
            window.clearTimeout(timeout);
            setWsReady(true);
            resolve(ws);
          } else if (msg.type === 'ws:error') {
            window.clearTimeout(timeout);
            setWsReady(false);
            reject(new Error(msg.error || 'Workspace auth rejected.'));
          } else if (msg.type === 'ssh:ready') {
            setSshStatus('connected');
            setSshStatusMsg(
              `Connected to ${msg.username}@${msg.host}`
            );
            onAuditEvent?.(
              'Web-SSH session connected',
              `${msg.username}@${msg.host}`
            );
          } else if (msg.type === 'ssh:data' && typeof msg.data === 'string') {
            setSshOutput((prev) => (prev + stripAnsi(msg.data!)).slice(-24000));
          } else if (msg.type === 'ssh:error') {
            setSshStatus('disconnected');
            setSshStatusMsg(msg.error || 'SSH error.');
          } else if (msg.type === 'ssh:closed') {
            setSshStatus('disconnected');
            setSshStatusMsg(msg.reason || 'SSH session closed.');
          } else if (msg.type === 'mqtt:ready') {
            setMqttStatus('connected');
            setMqttStatusMsg(`Connected to ${msg.brokerUrl}`);
            onAuditEvent?.('MQTT IoT bridge connected', msg.brokerUrl || '');
          } else if (msg.type === 'mqtt:subscribed' && msg.topic) {
            if (msg.ok) {
              setSubscribedTopics((prev) =>
                prev.includes(msg.topic!) ? prev : [msg.topic!, ...prev]
              );
            } else {
              setMqttStatusMsg(msg.error || `Subscribe failed: ${msg.topic}`);
            }
          } else if (msg.type === 'mqtt:message' && msg.topic) {
            setMqttMessages((prev) =>
              [
                {
                  id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  topic: msg.topic!,
                  payload: msg.payload || '',
                  qos: msg.qos || 0,
                  retain: Boolean(msg.retain),
                  receivedAt: msg.receivedAt || new Date().toISOString(),
                },
                ...prev,
              ].slice(0, 60)
            );
          } else if (msg.type === 'mqtt:error') {
            setMqttStatus('disconnected');
            setMqttStatusMsg(msg.error || 'MQTT connection error.');
          } else if (msg.type === 'mqtt:closed') {
            setMqttStatus('disconnected');
            setMqttStatusMsg('MQTT broker disconnected.');
          }
        } catch {
          // Ignore malformed WS message
        }
      });

      ws.addEventListener('close', () => {
        setWsReady(false);
        setSshStatus('disconnected');
        setMqttStatus('disconnected');
      });
    });
  }, [getUserToken, sessionKey, wsReady, onAuditEvent]);

  useEffect(() => {
    return () => {
      if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) {
        wsRef.current.close();
      }
    };
  }, []);

  // --- SSH HANDLERS ---
  const handleConnectSsh = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sshHost.trim() || !sshUser.trim()) {
      setSshStatusMsg('Enter target hostname/IP and username.');
      return;
    }
    if (sshAuthType === 'password' && !sshPassword) {
      setSshStatusMsg('Enter your SSH password.');
      return;
    }
    if (sshAuthType === 'key' && !sshPrivateKey.trim()) {
      setSshStatusMsg('Paste your SSH private key.');
      return;
    }

    setSshStatus('connecting');
    setSshStatusMsg(`Connecting to ${sshUser.trim()}@${sshHost.trim()}...`);
    try {
      const ws = await ensureAuthenticatedSocket();
      ws.send(
        JSON.stringify({
          type: 'ssh-connect',
          host: sshHost.trim(),
          port: sshPort,
          username: sshUser.trim(),
          ...(sshAuthType === 'key'
            ? { privateKey: sshPrivateKey }
            : { password: sshPassword }),
          cols: 100,
          rows: 28,
        })
      );
    } catch (err) {
      setSshStatus('disconnected');
      setSshStatusMsg(
        err instanceof Error ? err.message : 'Unable to establish SSH tunnel.'
      );
    }
  };

  const handleSendSshRaw = (rawData: string) => {
    if (sshStatus !== 'connected' || !wsRef.current) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'ssh-input',
        data: rawData,
      })
    );
  };

  const handleSendSshCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sshCmdInput.trim()) {
      handleSendSshRaw('\n');
      return;
    }
    handleSendSshRaw(`${sshCmdInput}\n`);
    setSshCmdInput('');
  };

  const handleDisconnectSsh = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'ssh-disconnect' }));
    }
    setSshStatus('disconnected');
  };

  const handleSaveSshProfile = () => {
    if (!sshHost.trim() || !sshUser.trim()) return;
    const entry: SshProfile = {
      id: `${Date.now()}`,
      label: sshLabel.trim() || `${sshUser.trim()}@${sshHost.trim()}`,
      host: sshHost.trim(),
      port: sshPort,
      username: sshUser.trim(),
    };
    setSshProfiles((prev) => [entry, ...prev].slice(0, 20));
    setSshLabel('');
  };

  // --- MQTT HANDLERS ---
  const handleConnectMqtt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brokerUrl.trim()) {
      setMqttStatusMsg('Enter an MQTT broker URL.');
      return;
    }

    setMqttStatus('connecting');
    setMqttStatusMsg(`Connecting to ${brokerUrl.trim()}...`);
    setSubscribedTopics([]);

    try {
      const ws = await ensureAuthenticatedSocket();
      ws.send(
        JSON.stringify({
          type: 'mqtt-connect',
          brokerUrl: brokerUrl.trim(),
          username: mqttUser.trim() || undefined,
          password: mqttPass || undefined,
          clientId: `ctrl_${operatorName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'op'}`,
        })
      );
    } catch (err) {
      setMqttStatus('disconnected');
      setMqttStatusMsg(
        err instanceof Error ? err.message : 'Unable to connect MQTT bridge.'
      );
    }
  };

  const handleSubscribeTopic = (topicToSub: string) => {
    if (mqttStatus !== 'connected' || !wsRef.current || !topicToSub.trim()) {
      return;
    }
    wsRef.current.send(
      JSON.stringify({
        type: 'mqtt-subscribe',
        topic: topicToSub.trim(),
        qos: 0,
      })
    );
  };

  const handlePublishMqtt = (
    topic: string,
    payload: string,
    retain = false
  ) => {
    if (mqttStatus !== 'connected' || !wsRef.current || !topic.trim()) {
      setMqttStatusMsg('Connect to an MQTT broker first.');
      return;
    }
    wsRef.current.send(
      JSON.stringify({
        type: 'mqtt-publish',
        topic: topic.trim(),
        payload,
        qos: 0,
        retain,
      })
    );
    setMqttStatusMsg(`Published "${payload}" to ${topic.trim()}`);
    onAuditEvent?.(`MQTT Publish: ${topic.trim()}`, payload.slice(0, 80));
  };

  const handleDisconnectMqtt = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'mqtt-disconnect' }));
    }
    setMqttStatus('disconnected');
  };

  const handleAddIotDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!iotName.trim() || !iotCmdTopic.trim()) return;
    const next: IotDeviceCard = {
      id: `${Date.now()}`,
      name: iotName.trim(),
      brokerUrl: brokerUrl.trim(),
      stateTopic: iotStateTopic.trim(),
      commandTopic: iotCmdTopic.trim(),
      onPayload: iotOnVal.trim() || 'ON',
      offPayload: iotOffVal.trim() || 'OFF',
    };
    setIotDevices((prev) => [next, ...prev].slice(0, 30));
    setIotName('');
    setShowAddIot(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="hidden sm:block h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-[#00E5FF]/25 bg-[#050B14]">
            <img
              src="/src/assets/images/ctrl_remote_gateway_1797187967152.jpg"
              alt="CTRL SSH terminal and IoT hardware gateway"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              SSH &amp; IoT Universal Gateway
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Open real interactive Web-SSH shells to Linux/VPS servers or
              connect IoT switches and sensors over CTRL&apos;s MQTT bridge.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0A1322] border border-white/8 w-fit">
          <button
            type="button"
            onClick={() => setGatewayMode('ssh')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              gatewayMode === 'ssh'
                ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Terminal className="h-4 w-4" aria-hidden="true" />
            <span>Web-SSH Terminal</span>
          </button>

          <button
            type="button"
            onClick={() => setGatewayMode('iot')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              gatewayMode === 'iot'
                ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Radio className="h-4 w-4" aria-hidden="true" />
            <span>MQTT IoT Bridge</span>
          </button>
        </div>
      </div>

      {gatewayMode === 'ssh' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* SSH Connection Panel */}
          <section className="ctrl-glass rounded-2xl p-5 sm:p-6 lg:col-span-5 space-y-4">
            <h2 className="text-base font-semibold text-white">
              SSH Target Connection
            </h2>

            {sshProfiles.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-slate-400">Saved Server Profiles:</p>
                <div className="flex flex-wrap gap-1.5">
                  {sshProfiles.map((prof) => (
                    <div
                      key={prof.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#07101F] px-2.5 py-1 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSshHost(prof.host);
                          setSshPort(prof.port);
                          setSshUser(prof.username);
                        }}
                        className="text-slate-200 hover:text-[#00E5FF] cursor-pointer"
                      >
                        {prof.label}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSshProfiles((prev) =>
                            prev.filter((p) => p.id !== prof.id)
                          )
                        }
                        aria-label={`Remove ${prof.label}`}
                        className="text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleConnectSsh} className="space-y-3">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label
                    htmlFor="ssh-host"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Public Hostname / IP
                  </label>
                  <input
                    id="ssh-host"
                    type="text"
                    value={sshHost}
                    onChange={(e) => setSshHost(e.target.value)}
                    placeholder="server.example.com"
                    className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ssh-port"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Port
                  </label>
                  <input
                    id="ssh-port"
                    type="number"
                    min={1}
                    max={65535}
                    value={sshPort}
                    onChange={(e) => setSshPort(Number(e.target.value) || 22)}
                    className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="ssh-user"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Username
                </label>
                <input
                  id="ssh-user"
                  type="text"
                  value={sshUser}
                  onChange={(e) => setSshUser(e.target.value)}
                  placeholder="ubuntu / root"
                  className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSshAuthType('password')}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-medium cursor-pointer ${
                    sshAuthType === 'password'
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-white/10 text-slate-400'
                  }`}
                >
                  Password
                </button>
                <button
                  type="button"
                  onClick={() => setSshAuthType('key')}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-medium cursor-pointer ${
                    sshAuthType === 'key'
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-white/10 text-slate-400'
                  }`}
                >
                  Private Key (PEM)
                </button>
              </div>

              {sshAuthType === 'password' ? (
                <div>
                  <label
                    htmlFor="ssh-pass"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Password (held in session memory only)
                  </label>
                  <input
                    id="ssh-pass"
                    type="password"
                    value={sshPassword}
                    onChange={(e) => setSshPassword(e.target.value)}
                    placeholder="Enter SSH password..."
                    className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                  />
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="ssh-key"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    OpenSSH / PEM Private Key (never saved)
                  </label>
                  <textarea
                    id="ssh-key"
                    rows={3}
                    value={sshPrivateKey}
                    onChange={(e) => setSshPrivateKey(e.target.value)}
                    placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                    className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 font-mono text-[11px] text-white outline-none focus:border-[#00E5FF]"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {sshStatus === 'connected' ? (
                  <button
                    type="button"
                    onClick={handleDisconnectSsh}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200 cursor-pointer"
                  >
                    <Square className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Disconnect SSH</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={sshStatus === 'connecting'}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-4 py-2.5 text-xs font-semibold text-[#050B14] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {sshStatus === 'connecting'
                        ? 'Connecting...'
                        : 'Open Live Terminal'}
                    </span>
                  </button>
                )}

                <input
                  type="text"
                  value={sshLabel}
                  onChange={(e) => setSshLabel(e.target.value)}
                  placeholder="Profile label"
                  aria-label="Profile label"
                  className="w-28 rounded-xl bg-[#07101F] border border-white/10 px-2.5 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                />
                <button
                  type="button"
                  onClick={handleSaveSshProfile}
                  className="rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-200 hover:border-[#00E5FF]/40 cursor-pointer"
                >
                  Save Host
                </button>
              </div>
            </form>

            {sshStatusMsg && (
              <p className="text-xs font-mono text-[#00E5FF]" role="status">
                {sshStatusMsg}
              </p>
            )}
          </section>

          {/* Interactive Remote Terminal Output */}
          <section className="ctrl-glass rounded-2xl p-5 sm:p-6 lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal
                  className="h-4 w-4 text-[#00E5FF]"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold text-white">
                  Interactive Remote Shell
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSendSshRaw('\x03')}
                  disabled={sshStatus !== 'connected'}
                  className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] font-mono text-slate-300 hover:border-[#00E5FF]/40 disabled:opacity-40 cursor-pointer"
                >
                  Ctrl+C
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard
                      .writeText(sshOutput)
                      .then(() => {
                        setCopiedOutput(true);
                        window.setTimeout(() => setCopiedOutput(false), 1500);
                      })
                      .catch(() => {});
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-300 cursor-pointer"
                >
                  {copiedOutput ? (
                    <Check
                      className="h-3 w-3 text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSshOutput('')}
                  className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-300 hover:text-rose-300 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Quick Diagnostics */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_SSH_CMDS.map((q) => (
                <button
                  key={q.cmd}
                  type="button"
                  disabled={sshStatus !== 'connected'}
                  onClick={() => handleSendSshRaw(`${q.cmd}\n`)}
                  className="rounded-lg border border-white/10 bg-[#07101F] px-2.5 py-1 text-[11px] text-slate-300 hover:border-[#00E5FF]/40 hover:text-[#00E5FF] disabled:opacity-40 cursor-pointer"
                >
                  {q.label}
                </button>
              ))}
            </div>

            <pre className="h-80 overflow-y-auto rounded-xl border border-white/10 bg-[#040811] p-4 font-mono text-xs text-emerald-300 whitespace-pre-wrap break-words leading-relaxed">
              {sshOutput ||
                'CTRL Web-SSH Terminal ready.\nConnect to a server on the left to start an interactive shell session.'}
              <div ref={terminalEndRef} />
            </pre>

            <form onSubmit={handleSendSshCommand} className="flex gap-2">
              <input
                type="text"
                value={sshCmdInput}
                onChange={(e) => setSshCmdInput(e.target.value)}
                disabled={sshStatus !== 'connected'}
                placeholder={
                  sshStatus === 'connected'
                    ? 'Type shell command and press Enter...'
                    : 'Connect SSH session first...'
                }
                className="flex-1 rounded-xl bg-[#07101F] border border-white/10 px-3.5 py-2.5 font-mono text-xs text-white placeholder-slate-500 outline-none focus:border-[#00E5FF] disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={sshStatus !== 'connected'}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 py-2.5 text-xs font-semibold text-[#050B14] disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Send</span>
              </button>
            </form>
          </section>
        </div>
      ) : (
        /* MQTT IOT BRIDGE */
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Broker & Topic Publisher */}
            <section className="ctrl-glass rounded-2xl p-5 sm:p-6 lg:col-span-5 space-y-4">
              <div className="flex items-center gap-2">
                <Wifi className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-white">
                  MQTT Broker Connection
                </h2>
              </div>

              <form onSubmit={handleConnectMqtt} className="space-y-3">
                <div>
                  <label
                    htmlFor="mqtt-broker"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Broker URL (mqtt://, mqtts://, ws://, wss://)
                  </label>
                  <input
                    id="mqtt-broker"
                    type="text"
                    value={brokerUrl}
                    onChange={(e) => setBrokerUrl(e.target.value)}
                    placeholder="mqtts://broker.hivemq.com:8883"
                    className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#00E5FF]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="mqtt-user"
                      className="block text-xs font-medium text-slate-300 mb-1"
                    >
                      Username (Optional)
                    </label>
                    <input
                      id="mqtt-user"
                      type="text"
                      value={mqttUser}
                      onChange={(e) => setMqttUser(e.target.value)}
                      className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="mqtt-pass"
                      className="block text-xs font-medium text-slate-300 mb-1"
                    >
                      Password (Optional)
                    </label>
                    <input
                      id="mqtt-pass"
                      type="password"
                      value={mqttPass}
                      onChange={(e) => setMqttPass(e.target.value)}
                      className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                    />
                  </div>
                </div>

                {mqttStatus === 'connected' ? (
                  <button
                    type="button"
                    onClick={handleDisconnectMqtt}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200 cursor-pointer"
                  >
                    <Square className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Disconnect Broker</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={mqttStatus === 'connecting'}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#7B61FF] px-4 py-2.5 text-xs font-semibold text-[#050B14] disabled:opacity-50 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {mqttStatus === 'connecting'
                        ? 'Connecting...'
                        : 'Connect IoT Broker'}
                    </span>
                  </button>
                )}
              </form>

              {mqttStatusMsg && (
                <p className="text-xs font-mono text-[#00E5FF]" role="status">
                  {mqttStatusMsg}
                </p>
              )}

              {/* Topic Subscribe & Publish */}
              <div className="space-y-3 border-t border-white/8 pt-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={subTopic}
                    onChange={(e) => setSubTopic(e.target.value)}
                    placeholder="Topic to subscribe (e.g. home/#)"
                    aria-label="Subscribe topic"
                    className="flex-1 rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#00E5FF]"
                  />
                  <button
                    type="button"
                    disabled={mqttStatus !== 'connected'}
                    onClick={() => handleSubscribeTopic(subTopic)}
                    className="rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/15 px-3.5 py-2 text-xs font-semibold text-[#00E5FF] disabled:opacity-40 cursor-pointer"
                  >
                    Subscribe
                  </button>
                </div>

                {subscribedTopics.length > 0 && (
                  <p className="text-[11px] font-mono text-slate-400">
                    Active subscriptions: {subscribedTopics.join(', ')}
                  </p>
                )}

                <div className="space-y-2 border-t border-white/8 pt-3">
                  <p className="text-xs font-medium text-slate-300">
                    Publish Control Command
                  </p>
                  <input
                    type="text"
                    value={pubTopic}
                    onChange={(e) => setPubTopic(e.target.value)}
                    placeholder="Command topic..."
                    aria-label="Publish topic"
                    className="w-full rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#00E5FF]"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={pubPayload}
                      onChange={(e) => setPubPayload(e.target.value)}
                      placeholder='Payload (e.g. ON or {"power":true})'
                      aria-label="Publish payload"
                      className="flex-1 rounded-xl bg-[#07101F] border border-white/10 px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#00E5FF]"
                    />
                    <button
                      type="button"
                      disabled={mqttStatus !== 'connected'}
                      onClick={() =>
                        handlePublishMqtt(pubTopic, pubPayload, pubRetain)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#050B14] disabled:opacity-40 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Publish</span>
                    </button>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pubRetain}
                      onChange={(e) => setPubRetain(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#00E5FF]"
                    />
                    <span>Retain last payload on broker</span>
                  </label>
                </div>
              </div>
            </section>

            {/* Saved IoT Switches & Live Telemetry Stream */}
            <section className="ctrl-glass rounded-2xl p-5 sm:p-6 lg:col-span-7 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-white">
                    IoT Devices &amp; Telemetry Stream
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddIot((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showAddIot ? 'Close' : 'Add Device Switch'}</span>
                </button>
              </div>

              {showAddIot && (
                <form
                  onSubmit={handleAddIotDevice}
                  className="rounded-xl border border-[#00E5FF]/25 bg-[#07101F] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={iotName}
                      onChange={(e) => setIotName(e.target.value)}
                      placeholder="Device name (e.g. Lab Smart Relay)"
                      className="rounded-lg bg-[#050B14] border border-white/10 px-3 py-2 text-xs text-white outline-none focus:border-[#00E5FF]"
                    />
                    <input
                      type="text"
                      value={iotCmdTopic}
                      onChange={(e) => setIotCmdTopic(e.target.value)}
                      placeholder="Command topic (e.g. ctrl/iot/relay/cmd)"
                      className="rounded-lg bg-[#050B14] border border-white/10 px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#00E5FF]"
                    />
                    <input
                      type="text"
                      value={iotStateTopic}
                      onChange={(e) => setIotStateTopic(e.target.value)}
                      placeholder="State topic (optional)"
                      className="rounded-lg bg-[#050B14] border border-white/10 px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#00E5FF]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={iotOnVal}
                        onChange={(e) => setIotOnVal(e.target.value)}
                        placeholder="ON payload"
                        className="rounded-lg bg-[#050B14] border border-white/10 px-2.5 py-2 font-mono text-xs text-white outline-none focus:border-[#00E5FF]"
                      />
                      <input
                        type="text"
                        value={iotOffVal}
                        onChange={(e) => setIotOffVal(e.target.value)}
                        placeholder="OFF payload"
                        className="rounded-lg bg-[#050B14] border border-white/10 px-2.5 py-2 font-mono text-xs text-white outline-none focus:border-[#00E5FF]"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="rounded-lg bg-[#00E5FF] px-4 py-1.5 text-xs font-semibold text-[#050B14] cursor-pointer"
                    >
                      Save IoT Control Card
                    </button>
                  </div>
                </form>
              )}

              {iotDevices.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {iotDevices.map((dev) => (
                    <article
                      key={dev.id}
                      className="rounded-xl border border-white/10 bg-[#07101F] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-white truncate">
                            {dev.name}
                          </h3>
                          <p className="text-[11px] font-mono text-slate-400 truncate">
                            {dev.commandTopic}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setIotDevices((prev) =>
                              prev.filter((d) => d.id !== dev.id)
                            )
                          }
                          aria-label={`Remove ${dev.name}`}
                          className="text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={mqttStatus !== 'connected'}
                          onClick={() =>
                            handlePublishMqtt(dev.commandTopic, dev.onPayload)
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1 text-xs font-medium text-emerald-300 disabled:opacity-40 cursor-pointer"
                        >
                          <Power className="h-3 w-3" aria-hidden="true" />
                          <span>{dev.onPayload}</span>
                        </button>
                        <button
                          type="button"
                          disabled={mqttStatus !== 'connected'}
                          onClick={() =>
                            handlePublishMqtt(dev.commandTopic, dev.offPayload)
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 border border-rose-500/35 px-2.5 py-1 text-xs font-medium text-rose-300 disabled:opacity-40 cursor-pointer"
                        >
                          <span>{dev.offPayload}</span>
                        </button>
                        {dev.stateTopic && (
                          <button
                            type="button"
                            disabled={mqttStatus !== 'connected'}
                            onClick={() => handleSubscribeTopic(dev.stateTopic)}
                            className="rounded-lg border border-white/10 px-2 py-1 text-[11px] text-slate-300 hover:text-[#00E5FF] disabled:opacity-40 cursor-pointer"
                          >
                            Watch State
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {/* Live Incoming Messages */}
              <div className="space-y-2 border-t border-white/8 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Live MQTT Stream ({mqttMessages.length})
                  </span>
                  {mqttMessages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMqttMessages([])}
                      className="text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      Clear Feed
                    </button>
                  )}
                </div>

                {mqttMessages.length === 0 ? (
                  <div className="rounded-xl border border-white/8 bg-[#040811] p-6 text-center text-xs text-slate-400">
                    Connect to a broker and subscribe to a topic to inspect
                    live sensor telemetry and switch confirmations.
                  </div>
                ) : (
                  <ul className="space-y-2 max-h-64 overflow-y-auto">
                    {mqttMessages.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-xl border border-white/8 bg-[#040811] p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[#00E5FF] truncate">
                            {item.topic}
                          </span>
                          <time className="text-[11px] text-slate-500 tabular-nums shrink-0">
                            {new Date(item.receivedAt).toLocaleTimeString()}
                          </time>
                        </div>
                        <p className="font-mono text-slate-200 break-words">
                          {item.payload}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
