import React, { useState, useRef, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import {
  MessageSquare, Send, BrainCircuit, Target, User, Bot,
  Sparkles, CheckCircle2, Search, Filter,
  Tag, X, Check, Plus, Trash2, MessageCircle, CreditCard, CalendarCheck, Users,
  ArrowLeft, Paperclip, Image, Video, FileText, Pencil,
  Phone, Mail, Globe, Star, Building2, Clock, Calendar, Zap, Hash
} from "lucide-react";
import { addNotification } from "@/lib/notifications";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/AuthContext";

const initialKnowledge = `Escribe aquí la información de tu negocio: servicios, precios, horarios, políticas, etc. El agente IA usará esta base de conocimientos para responder a tus clientes.`;

function formatMsgTime(createdAt: string): string {
  if (!createdAt) return '';
  try {
    const d = new Date(createdAt.endsWith('Z') ? createdAt : createdAt + 'Z');
    return d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  } catch { return ''; }
}

function renderContent(text: string, darkMode: boolean) {
  // Split by markdown links [label](url) or bare URLs
  const parts = text.split(/(\[([^\]]+)\]\((https?:\/\/[^\)]+)\)|https?:\/\/\S+)/g);
  const result: React.ReactNode[] = [];
  let i = 0;
  const processed = new Set<number>();

  // Use a regex to find all tokens in order
  const tokenRe = /\[([^\]]+)\]\((https?:\/\/[^\)]+)\)|https?:\/\/\S+/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(text)) !== null) {
    // Plain text before this match
    if (match.index > lastIndex) {
      result.push(<span key={i++}>{text.slice(lastIndex, match.index)}</span>);
    }

    const full = match[0];
    const label = match[1]; // defined only for [label](url)
    const url = match[2] || full; // url from markdown or bare url
    const cleanUrl = url.replace(/[).,!?]+$/, ''); // strip trailing punctuation from bare URLs
    const ext = cleanUrl.split('?')[0].split('.').pop()?.toLowerCase() || '';
    const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext);
    const isVideo = ['mp4', 'webm', 'mov', 'avi'].includes(ext);

    if (isImage) {
      result.push(
        <a key={i++} href={cleanUrl} target="_blank" rel="noopener noreferrer" className="block my-1">
          <img src={cleanUrl} alt={label || 'imagen'} className="rounded-lg max-w-[260px] max-h-[220px] object-contain border border-slate-200 hover:opacity-90 transition-opacity cursor-pointer" />
        </a>
      );
    } else if (isVideo) {
      result.push(
        <a key={i++} href={cleanUrl} target="_blank" rel="noopener noreferrer" className={cn("flex items-center gap-2 my-1 px-3 py-2 rounded-lg border w-fit", darkMode ? "bg-slate-700 border-slate-600 hover:bg-slate-600" : "bg-slate-50 border-slate-200 hover:bg-slate-100")}>
          <Video className="w-4 h-4 shrink-0 text-rose-500" />
          <span className={cn("text-xs font-medium underline truncate max-w-[200px]", darkMode ? "text-indigo-300" : "text-indigo-600")}>{label || 'Ver video'}</span>
        </a>
      );
    } else {
      result.push(
        <a key={i++} href={cleanUrl} target="_blank" rel="noopener noreferrer" className={cn("underline break-all", darkMode ? "text-indigo-300" : "text-indigo-600")}>
          {label || cleanUrl}
        </a>
      );
    }

    lastIndex = match.index + full.length;
  }

  // Remaining plain text
  if (lastIndex < text.length) {
    result.push(<span key={i++}>{text.slice(lastIndex)}</span>);
  }

  return result.length > 0 ? result : text;
}


const defaultInsights = {
  demographics: "Sin datos suficientes",
  interests: [],
  painPoints: [],
  needs: [],
  opportunities: [],
  buyingIntent: "Desconocida",
  platformParams: {
    meta: "Esperando más interacciones...",
    google: "Esperando más interacciones...",
    linkedin: "Esperando más interacciones..."
  }
};

const initialChats: any[] = [];

type ChatStatus = 'Nuevo' | 'Calificado' | 'En Negociación' | 'Cerrado Ganado' | 'Cerrado Perdido';

export default function Chats() {
  const { user } = useAuth();
  const companyAvatarUrl = user?.avatar_url || null;
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'lead' | 'audience' | 'debug'>('lead');
  const [lastDebugInfo, setLastDebugInfo] = useState<{ estado: string; parts: string[]; contextLength: number; kbPreview: string } | null>(null);
  const [agentName, setAgentName] = useState('Agente IA');
  const [showTrainingModal, setShowTrainingModal] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const [knowledgeBase, setKnowledgeBase] = useState(initialKnowledge);
  const [chats, setChats] = useState<any[]>([]);
  const [loadingLeads, setLoadingLeads] = useState(true);
  // Messages are stored separately to prevent sidebar re-renders on every message poll
  const [chatMessages, setChatMessages] = useState<Record<number, any[]>>({});

  const [isTraining, setIsTraining] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<{ name: string, size: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeChatId, setActiveChatId] = useState<number | null>(chats[0]?.id || null);
  const activeChat = chats.find((c: any) => c.id === activeChatId) || chats[0] || null;
  const activeMessages = activeChatId ? (chatMessages[activeChatId] || []) : [];

  const [inputValue, setInputValue] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [simMode, setSimMode] = useState(false);
  const [simInput, setSimInput] = useState("");
  const [isUpdatingAudience, setIsUpdatingAudience] = useState(false);
  const [saleToast, setSaleToast] = useState<string | null>(null);
  const [pagoRequerido, setPagoRequerido] = useState<{ monto: number; concepto: string; fecha: string; personas: number } | null>(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("Todos");
  const [tagFilter, setTagFilter] = useState<string>('');
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const filterMenuRef = useRef<HTMLDivElement>(null);

  const [showTagInput, setShowTagInput] = useState(false);
  const [newTagInput, setNewTagInput] = useState("");
  const [editingScore, setEditingScore] = useState(false);
  const [scoreInput, setScoreInput] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [editingCompany, setEditingCompany] = useState(false);
  const [companyInput, setCompanyInput] = useState("");
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailInput, setEmailInput] = useState("");

  // Side panel state
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelVisible, setPanelVisible] = useState(false);
  const [panelTab, setPanelTab] = useState<'info' | 'conversacion' | 'resumen' | 'atribucion' | 'notas' | 'resultado'>('info');
  const [leadNotes, setLeadNotes] = useState<Record<number, string>>({});
  const [summaryData, setSummaryData] = useState<Record<number, string>>({});

  // Lead Assignment
  const [agents, setAgents] = useState<any[]>([]);

  // Custom Fields
  const [customFieldDefs, setCustomFieldDefs] = useState<any[]>([]);
  const [customFieldValues, setCustomFieldValues] = useState<Record<number, string>>({});
  const [cfSaving, setCfSaving] = useState(false);

  // SLA
  const [slaStatus, setSlaStatus] = useState<Record<number, 'ok' | 'warning' | 'critical'>>({});
  const [summaryLoading, setSummaryLoading] = useState(false);

  // Mobile navigation: show chat panel instead of list
  const [showChat, setShowChat] = useState(false);

  // File picker (operator media send)
  const [showFilePicker, setShowFilePicker] = useState(false);
  const [pickerFiles, setPickerFiles] = useState<any[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [sendingFileId, setSendingFileId] = useState<number | null>(null);
  const filePickerRef = useRef<HTMLDivElement>(null);

  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editingMsgContent, setEditingMsgContent] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const prevChatIdRef = useRef<number | null>(null);

  const scrollToBottom = (instant = false) => {
    const container = messagesContainerRef.current;
    if (!container) return;
    if (instant) {
      container.scrollTop = container.scrollHeight;
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const syncTheme = () => {
      const isDark =
        localStorage.getItem("theme") === "dark" ||
        document.documentElement.classList.contains("dark");
      setDarkMode(isDark);
    };
    syncTheme();
    window.addEventListener("storage", syncTheme);
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      window.removeEventListener("storage", syncTheme);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (panelTab !== 'conversacion') return;
    const chatChanged = prevChatIdRef.current !== activeChatId;
    prevChatIdRef.current = activeChatId;
    scrollToBottom(true);
  }, [activeMessages, activeChatId, panelTab]);

  // Load data from backend API
  useEffect(() => {
    const loadData = async () => {
      try {
        // Leads is critical — load first, always works for all roles
        const leadsData = await api.getLeads();
        setChats(leadsData);
        setLoadingLeads(false);

        const paramLeadId = searchParams.get('lead');
        const paramStatus  = searchParams.get('status');
        const paramHuman   = searchParams.get('human');

        if (paramStatus) setStatusFilter(paramStatus);
        if (paramHuman === '1') setStatusFilter('Humano');

        let initialId: number | null = null;
        if (paramLeadId) {
          const targetId = parseInt(paramLeadId);
          const found = leadsData.find((l: any) => l.id === targetId);
          initialId = found ? targetId : (leadsData.length > 0 ? leadsData[0].id : null);
        } else if (paramStatus) {
          const first = leadsData.find((l: any) => l.status === paramStatus);
          initialId = first?.id ?? (leadsData.length > 0 ? leadsData[0].id : null);
        } else if (paramHuman === '1') {
          const first = leadsData.find((l: any) => l.human_mode);
          initialId = first?.id ?? (leadsData.length > 0 ? leadsData[0].id : null);
        } else if (leadsData.length > 0) {
          initialId = leadsData[0].id;
        }
        setActiveChatId(initialId);
        if (initialId) {
          api.getMessages(initialId).then(msgs => {
            setChatMessages(prev => ({ ...prev, [initialId!]: msgs }));
          }).catch(() => {});
        }

        // Knowledge/agent — optional, may fail for sub-users (blockSubUsers), ignore errors
        api.getKnowledge().then(kbData => {
          if (kbData?.content) setKnowledgeBase(kbData.content);
        }).catch(() => {});
        api.getAgentName().then(agentData => {
          if (agentData?.agentName) setAgentName(agentData.agentName);
        }).catch(() => {});
        // Load agents for assignment and custom field defs
        api.getAgents().then(setAgents).catch(() => {});
        api.getCustomFields().then(setCustomFieldDefs).catch(() => {});

      } catch (err) {
        console.error('Error loading chats data:', err);
        setLoadingLeads(false);
      }
    };
    loadData();
  }, []);

  // Auto-generate summary in background when messages load for a lead
  useEffect(() => {
    if (!activeChatId) return;
    const msgs = chatMessages[activeChatId];
    if (!msgs || msgs.length === 0) return;
    if (summaryData[activeChatId]) return; // already done
    api.aiSummarize({ messages: msgs, leadId: activeChatId })
      .then(d => { setSummaryData(prev => ({ ...prev, [activeChatId]: d.summary })); })
      .catch(() => {});
  }, [chatMessages[activeChatId]?.length, activeChatId]);

  // Load messages + insights on demand when switching to a lead
  useEffect(() => {
    if (!activeChatId) return;
    // Load messages if not yet loaded
    if (!chatMessages[activeChatId]) {
      api.getMessages(activeChatId).then(msgs => {
        setChatMessages(prev => ({ ...prev, [activeChatId]: msgs }));
      }).catch(() => {});
    }
    // Load insights if not yet present in state
    const current = chats.find((c: any) => c.id === activeChatId);
    if (!current?.insights) {
      api.getLead(activeChatId).then((lead: any) => {
        if (lead?.insights) {
          setChats(prev => prev.map((c: any) => c.id === activeChatId ? { ...c, insights: lead.insights } : c));
        }
      }).catch(() => {});
    }
    // Load custom field values for this lead
    const chatId = activeChatId;
    api.getLeadCustomFields(chatId).then(fields => {
      const vals: Record<number, string> = {};
      fields.forEach((f: any) => { vals[f.id] = f.value || ''; });
      setCustomFieldValues(vals);
    }).catch(() => {});
  }, [activeChatId]);

  // Clear payment state when switching chats
  useEffect(() => { setPagoRequerido(null); }, [activeChatId]);

  // Show loading state in Resumen tab while summary is being generated
  useEffect(() => {
    if (panelTab !== 'resumen' || !activeChatId) return;
    if (summaryData[activeChatId]) return;
    const msgs = chatMessages[activeChatId] || [];
    if (msgs.length === 0) return;
    setSummaryLoading(true);
    // Summary is already being generated by the background effect; just show loading until it arrives
    const check = setInterval(() => {
      setSummaryData(prev => {
        if (prev[activeChatId]) { setSummaryLoading(false); clearInterval(check); }
        return prev;
      });
    }, 500);
    return () => clearInterval(check);
  }, [panelTab, activeChatId, summaryData[activeChatId!]]);

  // Auto-extract Sellia insights when Sellia tab is opened and no data yet
  useEffect(() => {
    if (panelTab !== 'atribucion' || !activeChatId) return;
    const chat = chats.find((c: any) => c.id === activeChatId);
    const hasInsights = chat?.insights && (
      (chat.insights.opportunities?.length > 0) ||
      (chat.insights.painPoints?.length > 0) ||
      (chat.insights.needs?.length > 0) ||
      chat.insights.buyingIntent
    );
    if (hasInsights) return;
    const msgs = chatMessages[activeChatId] || [];
    if (msgs.length === 0) return;
    extractAudienceInsights(msgs);
  }, [panelTab, activeChatId]);

  // Poll messages for the active chat every 3s — only updates chatMessages, never touches chats (sidebar stays stable)
  useEffect(() => {
    if (!activeChatId) return;
    const poll = setInterval(async () => {
      try {
        const msgs = await api.getMessages(activeChatId);
        setChatMessages(prev => {
          const existing = prev[activeChatId];
          if (existing && JSON.stringify(existing) === JSON.stringify(msgs)) return prev;
          return { ...prev, [activeChatId]: msgs };
        });
      } catch { }
    }, 3000);
    return () => clearInterval(poll);
  }, [activeChatId]);

  // SLA polling every 60s
  useEffect(() => {
    const loadSla = () => api.getSlaStatus().then(statuses => {
      const map: Record<number, 'ok' | 'warning' | 'critical'> = {};
      statuses.forEach((s: any) => { map[s.leadId] = s.sla; });
      setSlaStatus(map);
    }).catch(() => {});
    loadSla();
    const interval = setInterval(loadSla, 60000);
    return () => clearInterval(interval);
  }, []);

  // Poll leads list every 15s — only updates metadata (name/status/score/email), never messages
  useEffect(() => {
    const poll = setInterval(async () => {
      try {
        const leadsData = await api.getLeads();
        setChats(prev => {
          let changed = false;
          const merged = leadsData.map((lead: any) => {
            const { messages: _msgs, ...meta } = lead;
            const existing = prev.find((c: any) => c.id === lead.id);
            if (!existing) { changed = true; return meta; }
            if (existing.status !== meta.status || existing.name !== meta.name ||
              existing.score !== meta.score || existing.email !== meta.email ||
              existing.humanMode !== meta.humanMode || existing.human_mode !== meta.human_mode) {
              changed = true;
              return { ...existing, ...meta };
            }
            return existing;
          });
          if (!changed && merged.length === prev.length) return prev;
          return merged;
        });
      } catch { }
    }, 15000);
    return () => clearInterval(poll);
  }, []);

  const handleSaveKnowledge = async () => {
    setIsTraining(true);
    try {
      await api.updateKnowledge({ content: knowledgeBase });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      console.error('Error saving knowledge:', err);
    } finally {
      setIsTraining(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newFile = files[0];
    const fileData = {
      name: newFile.name,
      size: (newFile.size / 1024).toFixed(1) + ' KB'
    };

    setUploadedFiles([...uploadedFiles, fileData]);

    // Simulate processing the document
    setTimeout(() => {
      setKnowledgeBase(prev => prev + `\n\n[Documento procesado: ${newFile.name}]\nContenido indexado y listo para ser usado por el agente.`);
    }, 1000);
  };

  const updateActiveChat = async (updates: any) => {
    // Route message updates to chatMessages (isolated — doesn't trigger sidebar re-render)
    if (updates.messages !== undefined) {
      setChatMessages(prev => ({ ...prev, [activeChatId!]: updates.messages }));
    }
    // Route metadata updates to chats (no messages key)
    const { messages: _msgs, ...metaUpdates } = updates;
    if (Object.keys(metaUpdates).length > 0) {
      setChats(prev => prev.map((c: any) => c.id === activeChatId ? { ...c, ...metaUpdates } : c));
    }
    try {
      if (
        metaUpdates.status ||
        metaUpdates.score !== undefined ||
        metaUpdates.humanMode !== undefined ||
        metaUpdates.tags ||
        metaUpdates.name ||
        metaUpdates.company
      ) {
        await api.updateLead(activeChatId!, metaUpdates);
      }
    } catch (err) {
      console.error('Error updating lead:', err);
    }
  };

  const handleStatusChange = (status: ChatStatus) => {
    const autoScore: Record<ChatStatus, number> = {
      'Nuevo': 10,
      'Calificado': 40,
      'En Negociación': 70,
      'Cerrado Ganado': 100,
      'Cerrado Perdido': 0,
    };
    updateActiveChat({ status, score: autoScore[status] });
    if (status === 'Cerrado Ganado') {
      addNotification({
        type: 'success',
        title: '¡Nuevo Cierre!',
        message: `${activeChat.name} ha cambiado su estado a Cerrado Ganado.`
      });
    }
  };

  const handleRemoveTag = (tag: string) => {
    const newTags = activeChat.tags.filter((t: string) => t !== tag);
    updateActiveChat({ tags: newTags });
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTagInput.trim();
    if (!trimmed || activeChat.tags.includes(trimmed)) return;
    updateActiveChat({ tags: [...activeChat.tags, trimmed] });
    setNewTagInput("");
    setShowTagInput(false);
  };

  const handleSaveScore = () => {
    const val = parseInt(scoreInput, 10);
    if (!isNaN(val) && val >= 0 && val <= 100) {
      updateActiveChat({ score: val });
    }
    setEditingScore(false);
  };

  const handleSaveName = () => {
    const trimmed = nameInput.trim();
    if (trimmed) updateActiveChat({ name: trimmed });
    setEditingName(false);
  };

  const handleSaveCompany = () => {
    const trimmed = companyInput.trim();
    if (trimmed) updateActiveChat({ company: trimmed });
    setEditingCompany(false);
  };

  const handleSaveEmail = () => {
    const trimmed = emailInput.trim();
    updateActiveChat({ email: trimmed || null });
    setEditingEmail(false);
  };

  const extractAudienceInsights = async (chatHistory: any[]) => {
    setIsUpdatingAudience(true);
    try {
      const data = await api.aiExtractInsights({ messages: chatHistory, leadId: activeChatId! });
      if (data && !data.error) {
        updateActiveChat({ insights: data });
      } else {
        console.warn("AI didn't return valid insights", data);
      }
    } catch (error) {
      console.error("Error updating audience (gracefully handled):", error);
      // We don't want an AI failure to break the chat app, so we just log it and move on.
    } finally {
      setIsUpdatingAudience(false);
    }
  };

  const getStatusColor = (status: ChatStatus) => {
    switch (status) {
      case 'Nuevo': return 'bg-blue-100 text-blue-700';
      case 'Calificado': return 'bg-amber-100 text-amber-700';
      case 'En Negociación': return 'bg-purple-100 text-purple-700';
      case 'Cerrado Ganado': return 'bg-emerald-100 text-emerald-700';
      case 'Cerrado Perdido': return 'bg-rose-100 text-rose-700';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  // Demo Simulator Functions
  const handleNewLead = async (channel: string = "WhatsApp") => {
    try {
      const newChat = await api.createLead({
        name: "Lead Demo " + Math.floor(Math.random() * 1000),
        company: "Empresa Local",
        channel: channel,
        status: "Nuevo",
        score: Math.floor(Math.random() * 40) + 10,
        tags: ["Demo"],
        messages: []
      });

      const { messages: _msgs, ...newMeta } = newChat;
      setChatMessages(prev => ({ ...prev, [newChat.id]: [] }));
      setChats(prev => [newMeta, ...prev]);
      setActiveChatId(newChat.id);

      await api.createNotification({
        type: 'lead',
        title: 'Nuevo Lead',
        message: `${newChat.name} ha iniciado una conversación por ${channel}.`
      });
    } catch (err) {
      console.error('Error creating lead:', err);
    }
  };

  const handleDeleteChat = async (id: number) => {
    try {
      await api.deleteLead(id);
      const updatedChats = chats.filter((c: any) => c.id !== id);
      setChats(updatedChats);
      setChatMessages(prev => { const next = { ...prev }; delete next[id]; return next; });
      if (activeChatId === id) {
        setActiveChatId(updatedChats[0]?.id || null);
        setShowChat(false);
      }
    } catch (err) {
      console.error('Error deleting lead:', err);
    }
  };

  const simulateLeadReply = async () => {
    if (!activeChat) return;
    const replies = [
      "Me parece interesante, ¿cuál es el siguiente paso?",
      "¿Tienen algún descuento si pago el año completo?",
      "Perfecto, envíame la propuesta por correo.",
      "Tengo una duda sobre el soporte, ¿es 24/7?"
    ];
    const randomReply = replies[Math.floor(Math.random() * replies.length)];

    const userMsg = { role: 'user', content: randomReply };
    const newMessages = [...activeMessages, userMsg];
    updateActiveChat({ messages: newMessages });

    // Persist simulated user message to backend
    try {
      await api.addMessage(activeChatId!, { role: 'user', content: randomReply });
    } catch (err) {
      console.error('Error saving simulated message:', err);
    }

    // Trigger AI response automatically or update insights if in human mode
    setTimeout(() => {
      if (!activeChat.humanMode) {
        triggerAIResponse(newMessages);
      } else {
        extractAudienceInsights(newMessages);
      }
    }, 500);
  };

  const triggerAIResponse = async (currentMessages: any[]) => {
    if (activeChat?.humanMode) return;
    setIsTyping(true);
    try {
      const response = await api.aiChat({
        leadId: activeChatId!,
        messages: currentMessages,
        knowledgeBase
      });

      const parts: string[] = response.parts?.length ? response.parts : [response.content || "Error al generar respuesta."];

      setLastDebugInfo({
        estado: response.newStatus || 'Nuevo',
        parts,
        contextLength: currentMessages.length,
        kbPreview: knowledgeBase ? knowledgeBase.substring(0, 300) + (knowledgeBase.length > 300 ? '…' : '') : '(vacía)',
      });

      let updatedMessages = [...currentMessages];

      for (let i = 0; i < parts.length; i++) {
        if (i > 0) {
          setIsTyping(true);
          await new Promise(r => setTimeout(r, 1000 + Math.random() * 1000));
        }
        setIsTyping(false);
        const aiMsg = { role: 'assistant', content: parts[i] };
        updatedMessages = [...updatedMessages, aiMsg];
        // Update only messages state — does NOT touch chats array → sidebar stays stable
        setChatMessages(prev => ({ ...prev, [activeChatId!]: [...updatedMessages] }));
      }

      // Display file attachment if AI requested one (ENVIAR_ARCHIVO or PAGO_REQUERIDO)
      if (response.fileInfo) {
        setIsTyping(true);
        await new Promise(r => setTimeout(r, 800 + Math.random() * 400));
        setIsTyping(false);
        const fileMsg = { role: 'assistant', content: `📎 ${response.fileInfo.original_name}`, _fileInfo: response.fileInfo };
        updatedMessages = [...updatedMessages, fileMsg];
        setChatMessages(prev => ({ ...prev, [activeChatId!]: [...updatedMessages] }));
      }

      let statusUpdates: any = {};
      if (response.saleDetected || response.newStatus === 'Cerrado Ganado') {
        statusUpdates = { status: 'Cerrado Ganado', score: 100 };
        setSaleToast(`¡Venta cerrada con ${activeChat?.name}! 🎉`);
        setTimeout(() => setSaleToast(null), 6000);
        addNotification({
          type: 'success',
          title: '🎉 ¡Venta Cerrada por IA!',
          message: `El agente cerró automáticamente la venta con ${activeChat?.name}.`
        });
      } else if (response.newStatus && response.newStatus !== 'Nuevo') {
        statusUpdates = { status: response.newStatus };
      } else if (response.humanRequested) {
        statusUpdates = { humanMode: true };
      }

      if (Object.keys(statusUpdates).length > 0) updateActiveChat(statusUpdates);
      if (response.pagoRequerido) setPagoRequerido(response.pagoRequerido);
      extractAudienceInsights(updatedMessages);
    } catch (error) {
      console.error("Error generating response:", error);
      setIsTyping(false);
      setChatMessages(prev => ({ ...prev, [activeChatId!]: [...currentMessages, { role: 'assistant', content: "Hubo un error de conexión con el agente." }] }));
    }
  };

  const handleSimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simInput.trim() || !activeChat) return;
    const content = simInput;
    setSimInput("");

    const userMsg = { role: 'user', content };
    const newMessages = [...activeMessages, userMsg];
    setChatMessages(prev => ({ ...prev, [activeChatId!]: newMessages }));

    try {
      await api.addMessage(activeChatId!, { role: 'user', content });
    } catch (err) {
      console.error('Error saving sim message:', err);
    }

    if (!activeChat.humanMode) {
      setTimeout(() => triggerAIResponse(newMessages), 500);
    }
  };

  const handleConfirmarPago = async () => {
    if (!pagoRequerido || !activeChatId || !activeChat) return;
    try {
      const fecha = pagoRequerido.fecha || new Date().toISOString().split('T')[0];
      await api.createCalendarEvent({
        title: pagoRequerido.concepto || `Reserva – ${activeChat.name}`,
        description: `Reserva confirmada. Monto pagado: $${pagoRequerido.monto?.toLocaleString('es-CL')} CLP.${pagoRequerido.personas ? ` Personas: ${pagoRequerido.personas}.` : ''}`,
        start_datetime: `${fecha}T11:00:00`,
        end_datetime: `${fecha}T17:00:00`,
        type: 'appointment',
        color: '#10b981',
        lead_id: activeChatId,
      });
      const confirmMsg = `✅ Pago de $${pagoRequerido.monto?.toLocaleString('es-CL')} CLP confirmado. Reserva agendada para el ${fecha} de 11:00 a 17:00 hrs. ¡Los esperamos! 🎉`;
      try { await api.sendWhatsappOperatorMessage(activeChatId, confirmMsg); } catch {
        try { await api.addMessage(activeChatId, { role: 'assistant', content: confirmMsg, source: 'human' } as any); } catch { }
      }
      setChatMessages(prev => ({ ...prev, [activeChatId]: [...(prev[activeChatId] || []), { role: 'assistant', content: confirmMsg, source: 'human' }] }));
      updateActiveChat({ status: 'Cerrado Ganado', score: 100 });
      setPagoRequerido(null);
      setSaleToast(`¡Reserva confirmada con ${activeChat.name}! 🎉`);
      setTimeout(() => setSaleToast(null), 6000);
    } catch (err) {
      console.error('Error confirming payment:', err);
    }
  };

  // Operator verifies real WhatsApp payment → AI resumes automatically
  const handleVerifyPayment = async () => {
    if (!activeChatId || !activeChat) return;
    setVerifyingPayment(true);
    try {
      const result = await api.verifyPayment(activeChatId);
      if (result.success) {
        // Update local state: clear payment_pending, mark as Cerrado Ganado
        updateActiveChat({ payment_pending: null, status: 'Cerrado Ganado', score: 100, human_mode: 0 });
        // Add AI confirmation message to local chat view
        if (result.aiMessage) {
          setChatMessages(prev => ({
            ...prev,
            [activeChatId]: [...(prev[activeChatId] || []), { role: 'assistant', content: result.aiMessage }],
          }));
        }
        setSaleToast(`✅ Pago verificado. ${result.bookingCreated ? 'Reserva confirmada. ' : ''}El agente IA reanudó la conversación${result.waSent ? ' y envió confirmación por WhatsApp' : ''}.`);
        setTimeout(() => setSaleToast(null), 7000);
      }
    } catch (err: any) {
      console.error('Error verifying payment:', err);
      setSaleToast(`Error al verificar: ${err.message}`);
      setTimeout(() => setSaleToast(null), 4000);
    } finally {
      setVerifyingPayment(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || !activeChat) return;

    const content = inputValue;
    setInputValue("");

    // Always send as operator to WhatsApp (and save to DB)
    const newMsg = { role: 'assistant', content, source: 'human' };
    const newMessages = [...activeMessages, newMsg];
    setChatMessages(prev => ({ ...prev, [activeChatId!]: newMessages }));

    try {
      await api.sendWhatsappOperatorMessage(activeChatId!, content);
    } catch {
      try { await api.addMessage(activeChatId!, { role: 'assistant', content, source: 'human' } as any); } catch { }
    }

  };

  const openFilePicker = async () => {
    setShowFilePicker(true);
    if (pickerFiles.length === 0) {
      setPickerLoading(true);
      try {
        const result = await api.getBusinessFiles();
        setPickerFiles(result.files || []);
      } catch { setPickerFiles([]); }
      finally { setPickerLoading(false); }
    }
  };

  const handleSendFile = async (file: any) => {
    if (!activeChatId || sendingFileId) return;
    setSendingFileId(file.id);
    const optimistic = { role: 'assistant', source: 'human', content: `[ARCHIVO:${JSON.stringify({ id: file.id, n: file.original_name, t: file.file_type, u: file.url_path })}]` };
    setChatMessages(prev => ({ ...prev, [activeChatId]: [...(prev[activeChatId] || []), optimistic] }));
    setShowFilePicker(false);
    try {
      await api.sendWhatsappOperatorFile(activeChatId, file.id);
    } catch { /* already shown optimistically */ }
    finally { setSendingFileId(null); }
  };

  const handleDeleteMessage = async (msgId: number) => {
    if (!activeChatId) return;
    try {
      await api.deleteMessage(activeChatId, msgId);
      setChatMessages(prev => ({
        ...prev,
        [activeChatId]: (prev[activeChatId] || []).filter((m: any) => m.id !== msgId)
      }));
    } catch (err) {
      console.error('Error deleting message:', err);
    }
  };

  const handleSaveEditMessage = async (msgId: number) => {
    if (!activeChatId || !editingMsgContent.trim()) return;
    try {
      const updated = await api.updateMessage(activeChatId, msgId, editingMsgContent.trim());
      setChatMessages(prev => ({
        ...prev,
        [activeChatId]: (prev[activeChatId] || []).map((m: any) =>
          m.id === msgId ? { ...m, content: updated.content ?? editingMsgContent.trim() } : m
        )
      }));
      setEditingMsgId(null);
      setEditingMsgContent("");
    } catch (err) {
      console.error('Error updating message:', err);
    }
  };

  const toggleHumanMode = () => {
    const newMode = !activeChat.humanMode;
    updateActiveChat({ humanMode: newMode });
    if (newMode) {
      addNotification({
        type: 'alert',
        title: 'Modo Humano Activado',
        message: `Has tomado el control de la conversación con ${activeChat.name}.`
      });
    }
  };

  const [showNewLeadMenu, setShowNewLeadMenu] = useState(false);
  const newLeadRef = useRef<HTMLDivElement>(null);


  const getStarsFromScore = (score: number) => {
    if (score >= 80) return 5;
    if (score >= 60) return 4;
    if (score >= 40) return 3;
    if (score >= 20) return 2;
    return 1;
  };

  const getSentimentEmoji = (intent?: string) => {
    if (!intent) return '😐';
    if (intent === 'Alta') return '😊';
    if (intent === 'Media') return '😐';
    return '😔';
  };

  const AVATAR_PALETTE = [
    ['bg-violet-100 text-violet-700', 'bg-violet-500'],
    ['bg-blue-100 text-blue-700', 'bg-blue-500'],
    ['bg-emerald-100 text-emerald-700', 'bg-emerald-500'],
    ['bg-amber-100 text-amber-700', 'bg-amber-500'],
    ['bg-rose-100 text-rose-700', 'bg-rose-500'],
    ['bg-indigo-100 text-indigo-700', 'bg-indigo-500'],
    ['bg-cyan-100 text-cyan-700', 'bg-cyan-500'],
    ['bg-pink-100 text-pink-700', 'bg-pink-500'],
    ['bg-orange-100 text-orange-700', 'bg-orange-500'],
    ['bg-teal-100 text-teal-700', 'bg-teal-500'],
  ];
  const getAvatarColors = (name: string) => AVATAR_PALETTE[(name.charCodeAt(0) || 0) % AVATAR_PALETTE.length];

  const formatShortDate = (dateStr?: string) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr.endsWith('Z') ? dateStr : dateStr + 'Z');
      return d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch { return '—'; }
  };

  const formatDayLabel = (dateStr: string) => {
    try {
      const d = new Date(dateStr.endsWith('Z') ? dateStr : dateStr + 'Z');
      const today = new Date();
      const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
      if (d.toDateString() === today.toDateString()) return 'Hoy';
      if (d.toDateString() === yesterday.toDateString()) return 'Ayer';
      return d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase();
    } catch { return ''; }
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (newLeadRef.current && !newLeadRef.current.contains(event.target as Node)) {
        setShowNewLeadMenu(false);
      }
      if (filterMenuRef.current && !filterMenuRef.current.contains(event.target as Node)) {
        setShowFilterMenu(false);
      }
      if (filePickerRef.current && !filePickerRef.current.contains(event.target as Node)) {
        setShowFilePicker(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredChats = chats.filter((chat: any) => {
    const matchesSearch = chat.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      chat.company.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "Todos"
      ? true
      : statusFilter === "Humano"
        ? !!chat.human_mode
        : chat.status === statusFilter;
    const matchesTag = !tagFilter || (Array.isArray(chat.tags) && chat.tags.includes(tagFilter));
    return matchesSearch && matchesStatus && matchesTag;
  });

  const allTags = Array.from(new Set(chats.flatMap((c: any) => Array.isArray(c.tags) ? c.tags : []))).filter(Boolean) as string[];

  if (loadingLeads) {
    return (
      <div className={cn("h-[calc(100vh-8rem)] flex items-center justify-center rounded-xl border", darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200")}>
        <div className="text-center px-4">
          <div className={cn("w-10 h-10 border-4 border-t-indigo-500 rounded-full animate-spin mx-auto mb-4", darkMode ? "border-slate-700" : "border-slate-200")} />
          <p className={cn("text-sm font-medium", darkMode ? "text-slate-400" : "text-slate-500")}>Cargando leads...</p>
        </div>
      </div>
    );
  }

  if (!activeChat && chats.length === 0) {
    return (
      <div
        className={cn(
          "h-[calc(100vh-8rem)] flex items-center justify-center rounded-xl border",
          darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200"
        )}
      >
        <div className="text-center px-4">
          <MessageSquare className={cn("w-12 h-12 mx-auto mb-4", darkMode ? "text-slate-600" : "text-slate-300")} />
          <h2 className={cn("text-lg font-bold mb-2", darkMode ? "text-white" : "text-slate-900")}>No hay leads</h2>
          <p className={cn("text-sm", darkMode ? "text-slate-400" : "text-slate-500")}>
            Los leads aparecerán aquí cuando los clientes escriban por WhatsApp.
          </p>
          <div className="relative inline-block" ref={newLeadRef}>
            {false && (
              <div
                className={cn(
                  "absolute top-full mt-2 w-48 rounded-xl shadow-lg border overflow-hidden z-50 left-1/2 -translate-x-1/2",
                  darkMode ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"
                )}
              >
                <div className={cn("p-2 text-xs font-semibold border-b", darkMode ? "text-slate-400 bg-slate-800 border-slate-700" : "text-slate-500 bg-slate-50 border-slate-100")}>
                  Seleccionar Canal
                </div>
                <button onClick={() => { handleNewLead("WhatsApp"); setShowNewLeadMenu(false); }} className={cn("w-full text-left px-4 py-2 text-sm transition-colors", darkMode ? "text-slate-200 hover:bg-slate-800" : "hover:bg-slate-50")}>WhatsApp</button>

              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col gap-4 relative">

      {/* ── Toolbar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <h2 className={cn("text-lg font-bold tracking-tight", darkMode ? "text-white" : "text-slate-900")}>
            Leads
            <span className={cn("text-sm font-normal ml-2", darkMode ? "text-slate-400" : "text-slate-500")}>
              ({filteredChats.length})
            </span>
          </h2>
          {chats.filter((c: any) => c.human_mode).length > 0 && (
            <button
              onClick={() => setStatusFilter('Humano')}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500 hover:bg-amber-400 transition-colors"
            >
              <span className="text-white text-[10px] font-bold">
                {chats.filter((c: any) => c.human_mode).length} pendiente{chats.filter((c: any) => c.human_mode).length > 1 ? 's' : ''}
              </span>
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {/* Search */}
          <div className="relative">
            <Search className={cn("absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5", darkMode ? "text-slate-500" : "text-slate-400")} />
            <input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Buscar..."
              className={cn(
                "pl-8 pr-3 py-1.5 rounded-lg text-sm outline-none border w-48",
                darkMode ? "bg-slate-800 border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500" : "bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-indigo-400"
              )}
            />
          </div>
          {/* Status Filter */}
          <div ref={filterMenuRef} className="relative">
            <button
              onClick={() => setShowFilterMenu(v => !v)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm border transition-colors",
                statusFilter !== 'Todos'
                  ? darkMode ? "bg-indigo-500/20 border-indigo-500/30 text-indigo-300" : "bg-indigo-50 border-indigo-200 text-indigo-700"
                  : darkMode ? "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
              )}
            >
              <Filter className="w-3.5 h-3.5" />
              {statusFilter}
            </button>
            {showFilterMenu && (
              <div className={cn("absolute right-0 top-full mt-1 w-48 rounded-xl shadow-lg border overflow-hidden z-30", darkMode ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200")}>
                {['Todos', 'Nuevo', 'Calificado', 'En Negociación', 'Cerrado Ganado', 'Cerrado Perdido', 'Humano'].map(s => (
                  <button
                    key={s}
                    onClick={() => { setStatusFilter(s); setShowFilterMenu(false); }}
                    className={cn(
                      "w-full text-left px-4 py-2 text-sm transition-colors flex items-center justify-between",
                      darkMode ? "text-slate-200 hover:bg-slate-800" : "text-slate-700 hover:bg-slate-50",
                      statusFilter === s && (darkMode ? "bg-indigo-500/10 text-indigo-300" : "bg-indigo-50 text-indigo-700")
                    )}
                  >
                    {s}
                    {statusFilter === s && <Check className="w-3.5 h-3.5" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tag Filter Pills */}
      {allTags.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          <span className={cn("text-[10px] font-medium uppercase tracking-wider shrink-0", darkMode ? "text-slate-500" : "text-slate-400")}>Tags:</span>
          <button
            onClick={() => setTagFilter('')}
            className={cn("px-2 py-0.5 rounded-full text-[11px] font-medium border transition-all",
              !tagFilter ? "bg-indigo-600 border-indigo-600 text-white" : darkMode ? "border-slate-700 text-slate-400 hover:border-slate-600" : "border-slate-200 text-slate-500 hover:border-slate-300"
            )}>Todos</button>
          {allTags.slice(0, 8).map(tag => (
            <button key={tag} onClick={() => setTagFilter(tag === tagFilter ? '' : tag)}
              className={cn("px-2 py-0.5 rounded-full text-[11px] font-medium border transition-all",
                tagFilter === tag ? "bg-indigo-600 border-indigo-600 text-white" : darkMode ? "border-slate-700 text-slate-400 hover:border-slate-600" : "border-slate-200 text-slate-500 hover:border-slate-300"
              )}>{tag}</button>
          ))}
        </div>
      )}

      {/* ── Leads Table ── */}
      <div className={cn("flex-1 overflow-auto rounded-xl border shadow-sm", darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200")}>
        {filteredChats.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full py-20 text-center px-4">
            <MessageSquare className={cn("w-12 h-12 mb-4", darkMode ? "text-slate-600" : "text-slate-300")} />
            <p className={cn("text-base font-semibold", darkMode ? "text-slate-300" : "text-slate-700")}>Sin leads</p>
            <p className={cn("text-sm mt-1", darkMode ? "text-slate-500" : "text-slate-400")}>
              {searchQuery || statusFilter !== 'Todos' ? 'No hay resultados para los filtros aplicados.' : 'Los leads aparecerán aquí cuando los clientes escriban por WhatsApp.'}
            </p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className={cn("border-b text-left", darkMode ? "border-slate-800 bg-slate-800/50" : "border-slate-100 bg-slate-50/80")}>
                <th className={cn("px-5 py-3 text-[11px] font-semibold uppercase tracking-wider", darkMode ? "text-slate-400" : "text-slate-400")}>Nombre</th>
                <th className={cn("px-5 py-3 text-[11px] font-semibold uppercase tracking-wider hidden sm:table-cell", darkMode ? "text-slate-400" : "text-slate-400")}>Teléfono</th>
                <th className={cn("px-5 py-3 text-[11px] font-semibold uppercase tracking-wider hidden md:table-cell", darkMode ? "text-slate-400" : "text-slate-400")}>Resumen de la conversación</th>
                <th className={cn("px-5 py-3 text-[11px] font-semibold uppercase tracking-wider hidden lg:table-cell", darkMode ? "text-slate-400" : "text-slate-400")}>Calificación</th>
                <th className={cn("px-5 py-3 text-[11px] font-semibold uppercase tracking-wider hidden xl:table-cell", darkMode ? "text-slate-400" : "text-slate-400")}>Estado</th>
                <th className={cn("px-5 py-3 text-[11px] font-semibold uppercase tracking-wider hidden xl:table-cell", darkMode ? "text-slate-400" : "text-slate-400")}>Primera Actividad</th>
              </tr>
            </thead>
            <tbody>
              {filteredChats.map((chat: any) => {
                const msgs = chatMessages[chat.id] || [];
                const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
                const isSelected = activeChatId === chat.id && panelOpen;
                const [avatarBg] = getAvatarColors(chat.name || 'A');
                const stars = getStarsFromScore(chat.score);
                return (
                  <tr
                    key={chat.id}
                    onClick={() => {
                      setActiveChatId(chat.id);
                      setPanelOpen(true);
                      setTimeout(() => setPanelVisible(true), 10);
                      setPanelTab('info');
                    }}
                    className={cn(
                      "border-b cursor-pointer transition-all duration-150",
                      isSelected
                        ? darkMode ? "bg-indigo-500/10 border-indigo-500/20" : "bg-indigo-50/80 border-indigo-100"
                        : darkMode ? "border-slate-800/80 hover:bg-slate-800/40" : "border-slate-100 hover:bg-slate-50/80"
                    )}
                  >
                    {/* Nombre */}
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="relative shrink-0">
                          <div className={cn("w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold", avatarBg)}>
                            {chat.name.charAt(0).toUpperCase()}
                          </div>
                          {slaStatus[chat.id] && slaStatus[chat.id] !== 'ok' && (
                            <span className={cn("absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 animate-pulse",
                              darkMode ? "border-slate-900" : "border-white",
                              slaStatus[chat.id] === 'critical' ? "bg-red-500" : "bg-amber-400"
                            )} title={slaStatus[chat.id] === 'critical' ? 'Tiempo de respuesta crítico' : 'Respuesta pendiente'} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className={cn("font-semibold text-sm truncate", darkMode ? "text-white" : "text-slate-800")}>{chat.name}</p>
                            {chat.assigned_to_name && (
                              <span className={cn("inline-flex items-center justify-center w-4 h-4 rounded-full text-[9px] font-bold shrink-0", darkMode ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-100 text-indigo-600")} title={`Asignado: ${chat.assigned_to_name}`}>
                                {chat.assigned_to_name[0].toUpperCase()}
                              </span>
                            )}
                          </div>
                          {chat.company && <p className={cn("text-xs truncate", darkMode ? "text-slate-400" : "text-slate-400")}>{chat.company}</p>}
                          {!!chat.human_mode && <span className="inline-block px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-700 rounded mt-0.5">Humano</span>}
                        </div>
                      </div>
                    </td>
                    {/* Teléfono */}
                    <td className="px-5 py-3.5 hidden sm:table-cell">
                      <span className={cn("text-sm font-mono", darkMode ? "text-slate-300" : "text-slate-600")}>
                        {chat.phone_number ? `+${String(chat.phone_number).replace(/^\+/, '')}` : '—'}
                      </span>
                    </td>
                    {/* Resumen conversación */}
                    <td className="px-5 py-3.5 hidden md:table-cell" style={{ maxWidth: '260px' }}>
                      {summaryData[chat.id] ? (
                        <span className={cn("text-sm line-clamp-1", darkMode ? "text-slate-400" : "text-slate-500")}>
                          {summaryData[chat.id]}
                        </span>
                      ) : lastMsg ? (
                        <span className={cn("text-sm line-clamp-1", darkMode ? "text-slate-400" : "text-slate-500")}>
                          {(lastMsg.content || '').replace(/\[ARCHIVO:.*?\]/g, '[Archivo adjunto]').substring(0, 100)}
                        </span>
                      ) : (
                        <span className={cn("text-xs italic", darkMode ? "text-slate-600" : "text-slate-400")}>Sin mensajes</span>
                      )}
                    </td>
                    {/* Calificación (stars) */}
                    <td className="px-5 py-3.5 hidden lg:table-cell">
                      <div className="flex items-center gap-0.5">
                        {[1,2,3,4,5].map(s => (
                          <span key={s} className={`text-base leading-none ${s <= stars ? 'text-amber-400' : darkMode ? 'text-slate-700' : 'text-slate-200'}`}>★</span>
                        ))}
                      </div>
                    </td>
                    {/* Estado */}
                    <td className="px-5 py-3.5 hidden xl:table-cell">
                      <span className={cn("px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap", getStatusColor(chat.status as ChatStatus))}>
                        {chat.status}
                      </span>
                    </td>
                    {/* Primera Actividad */}
                    <td className="px-5 py-3.5 hidden xl:table-cell">
                      <span className={cn("text-xs", darkMode ? "text-slate-400" : "text-slate-500")}>
                        {formatShortDate(chat.created_at)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Bottom Sheet Panel ── */}
      {panelOpen && activeChat && (
        <>
          {/* Backdrop */}
          <div
            className={cn(
              "fixed inset-0 z-[65] bg-black/40 backdrop-blur-[2px] transition-opacity duration-300",
              panelVisible ? "opacity-100" : "opacity-0"
            )}
            onClick={() => { setPanelVisible(false); setTimeout(() => setPanelOpen(false), 300); }}
          />
          {/* Panel */}
          <div className={cn(
            "fixed bottom-0 left-0 w-full z-[70] flex flex-col shadow-2xl rounded-t-2xl border-t transition-all duration-300 ease-out",
            panelVisible ? "translate-y-0 opacity-100" : "translate-y-full opacity-0",
            darkMode ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"
          )} style={{ height: '88vh' }}>

            {/* Panel Header */}
            <div className={cn("border-b shrink-0", darkMode ? "border-slate-700 bg-slate-800/80" : "border-slate-200 bg-white")}>
            <div className="max-w-7xl mx-auto px-6 py-4 flex items-center gap-3">
              <button
                onClick={() => { setPanelVisible(false); setTimeout(() => setPanelOpen(false), 300); }}
                className={cn("p-1.5 rounded-lg transition-colors shrink-0", darkMode ? "hover:bg-slate-700 text-slate-400" : "hover:bg-slate-100 text-slate-400")}
              >
                <X className="w-4 h-4" />
              </button>
              <div className={cn("w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0", getAvatarColors(activeChat.name || 'A')[0])}>
                {activeChat.name.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className={cn("font-bold text-base", darkMode ? "text-white" : "text-slate-900")}>{activeChat.name}</p>
                  <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-bold", getStatusColor(activeChat.status as ChatStatus))}>
                    {activeChat.status}
                  </span>
                  {!!activeChat.human_mode && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">Humano</span>}
                </div>
                <p className={cn("text-xs font-mono mt-0.5", darkMode ? "text-slate-400" : "text-slate-500")}>
                  {activeChat.phone_number ? `+${String(activeChat.phone_number).replace(/^\+/, '')}` : (activeChat.channel || 'WhatsApp')}
                </p>
              </div>
            </div>
            </div>

            {/* Panel Tabs */}
            <div className={cn("border-b shrink-0", darkMode ? "border-slate-700 bg-slate-800/40" : "border-slate-200 bg-white")}>
            <div className="max-w-7xl mx-auto flex">
              {([
                { key: 'info',         Icon: User,          label: 'Info' },
                { key: 'conversacion', Icon: MessageCircle, label: 'Chat' },
                { key: 'resumen',      Icon: FileText,      label: 'Resumen' },
                { key: 'atribucion',   Icon: Sparkles,      label: 'Sellia' },
                { key: 'notas',        Icon: Pencil,        label: 'Notas' },
                { key: 'resultado',    Icon: CheckCircle2,  label: 'Resultado' },
              ] as { key: typeof panelTab; Icon: React.ElementType; label: string }[]).map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setPanelTab(tab.key)}
                  className={cn(
                    "flex-1 flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium border-b-2 transition-colors",
                    panelTab === tab.key
                      ? darkMode ? "border-indigo-500 text-indigo-400" : "border-indigo-600 text-indigo-600"
                      : darkMode ? "border-transparent text-slate-500 hover:text-slate-300" : "border-transparent text-slate-400 hover:text-slate-600"
                  )}
                >
                  <tab.Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>
            </div>

            {/* Panel Content */}
            <div className="flex-1 overflow-hidden flex flex-col">

              {/* ── Información ── */}
              {panelTab === 'info' && (
                <div className="flex-1 overflow-y-auto">
                  <div className="max-w-7xl mx-auto w-full">
                  {/* Compact card rows */}
                  <div className={cn("divide-y", darkMode ? "divide-slate-800" : "divide-slate-100")}>

                    {/* Calificación */}
                    <div className="flex items-center px-5 py-3 gap-3">
                      <div className={cn("w-5 h-5 flex items-center justify-center shrink-0", darkMode ? "text-slate-500" : "text-slate-400")}>
                        <Star className="w-4 h-4" />
                      </div>
                      <span className={cn("text-xs font-medium w-28 shrink-0", darkMode ? "text-slate-400" : "text-slate-500")}>Calificación</span>
                      <div className="flex items-center gap-0.5">
                        {[1,2,3,4,5].map(s => (
                          <span key={s} className={`text-base leading-none ${s <= getStarsFromScore(activeChat.score) ? 'text-amber-400' : darkMode ? 'text-slate-700' : 'text-slate-200'}`}>★</span>
                        ))}
                        <span className={cn("text-xs ml-1.5", darkMode ? "text-slate-500" : "text-slate-400")}>{activeChat.score}/100</span>
                      </div>
                    </div>

                    {/* Teléfono */}
                    <div className="flex items-center px-5 py-3 gap-3">
                      <div className={cn("w-5 h-5 flex items-center justify-center shrink-0", darkMode ? "text-slate-500" : "text-slate-400")}>
                        <Phone className="w-4 h-4" />
                      </div>
                      <span className={cn("text-xs font-medium w-28 shrink-0", darkMode ? "text-slate-400" : "text-slate-500")}>Teléfono</span>
                      <span className={cn("text-sm font-mono", darkMode ? "text-slate-200" : "text-slate-700")}>
                        {activeChat.phone_number ? `+${String(activeChat.phone_number).replace(/^\+/, '')}` : "—"}
                      </span>
                    </div>

                    {/* Correo */}
                    <div className="flex items-center px-5 py-3 gap-3">
                      <div className={cn("w-5 h-5 flex items-center justify-center shrink-0", darkMode ? "text-slate-500" : "text-slate-400")}>
                        <Mail className="w-4 h-4" />
                      </div>
                      <span className={cn("text-xs font-medium w-28 shrink-0", darkMode ? "text-slate-400" : "text-slate-500")}>
                        Correo {activeChat.email && <span className="text-emerald-500">✓</span>}
                      </span>
                      {editingEmail ? (
                        <div className="flex gap-1 flex-1">
                          <input type="email" value={emailInput} onChange={e => setEmailInput(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') handleSaveEmail(); if (e.key === 'Escape') setEditingEmail(false); }}
                            autoFocus placeholder="correo@ejemplo.com"
                            className={cn("flex-1 px-2 py-1 border rounded text-xs outline-none", darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-300")} />
                          <button onClick={handleSaveEmail} className="px-2 py-1 bg-indigo-600 text-white rounded text-xs">✓</button>
                          <button onClick={() => setEditingEmail(false)} className="text-xs px-1">✕</button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 flex-1">
                          <span className={cn("text-sm flex-1", darkMode ? "text-slate-200" : "text-slate-700")}>
                            {activeChat.email || <span className={cn("italic text-xs", darkMode ? "text-slate-600" : "text-slate-400")}>Sin email</span>}
                          </span>
                          <button onClick={() => { setEmailInput(activeChat.email || ''); setEditingEmail(true); }} className={cn("text-xs", darkMode ? "text-indigo-400" : "text-indigo-500")}>Editar</button>
                        </div>
                      )}
                    </div>

                    {/* Canal */}
                    <div className="flex items-center px-5 py-3 gap-3">
                      <div className={cn("w-5 h-5 flex items-center justify-center shrink-0", darkMode ? "text-slate-500" : "text-slate-400")}>
                        <Globe className="w-4 h-4" />
                      </div>
                      <span className={cn("text-xs font-medium w-28 shrink-0", darkMode ? "text-slate-400" : "text-slate-500")}>Canal</span>
                      <span className={cn("text-sm", darkMode ? "text-slate-200" : "text-slate-700")}>{activeChat.channel || 'WhatsApp'}</span>
                    </div>

                    {/* Nombre */}
                    <div className="flex items-center px-5 py-3 gap-3">
                      <div className={cn("w-5 h-5 flex items-center justify-center shrink-0", darkMode ? "text-slate-500" : "text-slate-400")}>
                        <User className="w-4 h-4" />
                      </div>
                      <span className={cn("text-xs font-medium w-28 shrink-0", darkMode ? "text-slate-400" : "text-slate-500")}>Nombre</span>
                      {editingName ? (
                        <div className="flex gap-1 flex-1">
                          <input value={nameInput} onChange={e => setNameInput(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') handleSaveName(); if (e.key === 'Escape') setEditingName(false); }}
                            autoFocus className={cn("flex-1 px-2 py-1 border rounded text-xs outline-none", darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-300")} />
                          <button onClick={handleSaveName} className="px-2 py-1 bg-indigo-600 text-white rounded text-xs">✓</button>
                          <button onClick={() => setEditingName(false)} className="text-xs px-1">✕</button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 flex-1">
                          <span className={cn("text-sm font-medium flex-1", darkMode ? "text-slate-200" : "text-slate-800")}>{activeChat.name}</span>
                          <button onClick={() => { setNameInput(activeChat.name); setEditingName(true); }} className={cn("text-xs", darkMode ? "text-indigo-400" : "text-indigo-500")}>Editar</button>
                        </div>
                      )}
                    </div>

                    {/* Empresa */}
                    <div className="flex items-center px-5 py-3 gap-3">
                      <div className={cn("w-5 h-5 flex items-center justify-center shrink-0", darkMode ? "text-slate-500" : "text-slate-400")}>
                        <Building2 className="w-4 h-4" />
                      </div>
                      <span className={cn("text-xs font-medium w-28 shrink-0", darkMode ? "text-slate-400" : "text-slate-500")}>Empresa</span>
                      {editingCompany ? (
                        <div className="flex gap-1 flex-1">
                          <input value={companyInput} onChange={e => setCompanyInput(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') handleSaveCompany(); if (e.key === 'Escape') setEditingCompany(false); }}
                            autoFocus className={cn("flex-1 px-2 py-1 border rounded text-xs outline-none", darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-300")} />
                          <button onClick={handleSaveCompany} className="px-2 py-1 bg-indigo-600 text-white rounded text-xs">✓</button>
                          <button onClick={() => setEditingCompany(false)} className="text-xs px-1">✕</button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 flex-1">
                          <span className={cn("text-sm flex-1", darkMode ? "text-slate-200" : "text-slate-700")}>{activeChat.company || '—'}</span>
                          <button onClick={() => { setCompanyInput(activeChat.company || ''); setEditingCompany(true); }} className={cn("text-xs", darkMode ? "text-indigo-400" : "text-indigo-500")}>Editar</button>
                        </div>
                      )}
                    </div>

                    {/* Primer Contacto */}
                    <div className="flex items-center px-5 py-3 gap-3">
                      <div className={cn("w-5 h-5 flex items-center justify-center shrink-0", darkMode ? "text-slate-500" : "text-slate-400")}>
                        <Calendar className="w-4 h-4" />
                      </div>
                      <span className={cn("text-xs font-medium w-28 shrink-0", darkMode ? "text-slate-400" : "text-slate-500")}>Primer Contacto</span>
                      <span className={cn("text-sm", darkMode ? "text-slate-200" : "text-slate-700")}>{formatShortDate(activeChat.created_at)}</span>
                    </div>

                    {/* Última Actividad */}
                    <div className="flex items-center px-5 py-3 gap-3">
                      <div className={cn("w-5 h-5 flex items-center justify-center shrink-0", darkMode ? "text-slate-500" : "text-slate-400")}>
                        <Clock className="w-4 h-4" />
                      </div>
                      <span className={cn("text-xs font-medium w-28 shrink-0", darkMode ? "text-slate-400" : "text-slate-500")}>Última Actividad</span>
                      <span className={cn("text-sm", darkMode ? "text-slate-200" : "text-slate-700")}>{formatShortDate(activeChat.last_activity_at || activeChat.updated_at)}</span>
                    </div>

                    {/* Intención */}
                    <div className="flex items-center px-5 py-3 gap-3">
                      <div className={cn("w-5 h-5 flex items-center justify-center shrink-0", darkMode ? "text-slate-500" : "text-slate-400")}>
                        <Zap className="w-4 h-4" />
                      </div>
                      <span className={cn("text-xs font-medium w-28 shrink-0", darkMode ? "text-slate-400" : "text-slate-500")}>Intención</span>
                      {activeChat.insights?.buyingIntent ? (
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${activeChat.insights.buyingIntent === 'Alta' ? 'bg-emerald-100 text-emerald-700' : activeChat.insights.buyingIntent === 'Media' ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700'}`}>
                          {activeChat.insights.buyingIntent}
                        </span>
                      ) : <span className={cn("text-sm", darkMode ? "text-slate-600" : "text-slate-400")}>—</span>}
                    </div>

                    {/* Etiquetas */}
                    <div className="flex items-start px-5 py-3 gap-3">
                      <div className={cn("w-5 h-5 flex items-center justify-center shrink-0 mt-0.5", darkMode ? "text-slate-500" : "text-slate-400")}>
                        <Tag className="w-4 h-4" />
                      </div>
                      <span className={cn("text-xs font-medium w-28 shrink-0 mt-0.5", darkMode ? "text-slate-400" : "text-slate-500")}>Etiquetas</span>
                      <div className="flex flex-wrap gap-1.5 flex-1">
                        {activeChat.tags.map((tag: string, i: number) => (
                          <span key={i} className={cn("px-2 py-0.5 rounded text-xs font-medium flex items-center gap-1 border", darkMode ? "bg-slate-800 text-slate-300 border-slate-700" : "bg-slate-100 text-slate-700 border-slate-200")}>
                            {tag}
                            <button onClick={() => handleRemoveTag(tag)} className="hover:text-rose-500"><X className="w-2.5 h-2.5" /></button>
                          </span>
                        ))}
                        {!showTagInput ? (
                          <button onClick={() => setShowTagInput(true)} className={cn("px-2 py-0.5 rounded text-xs border border-dashed", darkMode ? "border-slate-600 text-slate-400" : "border-slate-300 text-slate-500")}>+ Añadir</button>
                        ) : (
                          <form onSubmit={handleAddTag} className="flex gap-1">
                            <input autoFocus value={newTagInput} onChange={e => setNewTagInput(e.target.value)}
                              onKeyDown={e => e.key === 'Escape' && setShowTagInput(false)}
                              placeholder="Etiqueta..." className={cn("px-2 py-0.5 border rounded text-xs outline-none w-20", darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-300")} />
                            <button type="submit" className="px-2 py-0.5 bg-indigo-600 text-white rounded text-xs">OK</button>
                            <button type="button" onClick={() => setShowTagInput(false)} className="text-xs px-1">✕</button>
                          </form>
                        )}
                      </div>
                    </div>

                    {/* Score */}
                    <div className="flex items-center px-5 py-3 gap-3">
                      <div className={cn("w-5 h-5 flex items-center justify-center shrink-0", darkMode ? "text-slate-500" : "text-slate-400")}>
                        <Hash className="w-4 h-4" />
                      </div>
                      <span className={cn("text-xs font-medium w-28 shrink-0", darkMode ? "text-slate-400" : "text-slate-500")}>Score</span>
                      {editingScore ? (
                        <div className="flex gap-1">
                          <input type="number" min={0} max={100} value={scoreInput}
                            onChange={e => setScoreInput(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') handleSaveScore(); if (e.key === 'Escape') setEditingScore(false); }}
                            autoFocus className={cn("w-16 px-2 py-1 border rounded text-xs outline-none", darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-300")} />
                          <button onClick={handleSaveScore} className="px-2 py-1 bg-indigo-600 text-white rounded text-xs">✓</button>
                          <button onClick={() => setEditingScore(false)} className="text-xs px-1">✕</button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3 flex-1">
                          <div className={cn("flex-1 rounded-full h-1.5 max-w-[100px]", darkMode ? "bg-slate-700" : "bg-slate-200")}>
                            <div className={`h-1.5 rounded-full ${activeChat.score > 70 ? 'bg-emerald-500' : activeChat.score > 40 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${activeChat.score}%` }} />
                          </div>
                          <span className={cn("text-sm font-bold", darkMode ? "text-white" : "text-slate-900")}>{activeChat.score}</span>
                          <button onClick={() => { setScoreInput(String(activeChat.score)); setEditingScore(true); }} className={cn("text-xs", darkMode ? "text-indigo-400" : "text-indigo-500")}>Editar</button>
                        </div>
                      )}
                    </div>

                    {/* Assignment */}
                    {agents.length > 0 && (
                      <div className="flex items-center px-5 py-3 gap-3">
                        <div className={cn("w-5 h-5 flex items-center justify-center shrink-0", darkMode ? "text-slate-500" : "text-slate-400")}>
                          <Users className="w-4 h-4" />
                        </div>
                        <span className={cn("text-xs font-medium w-28 shrink-0", darkMode ? "text-slate-400" : "text-slate-500")}>Asignado a</span>
                        <select
                          value={activeChat?.assigned_to || ''}
                          onChange={async (e) => {
                            const val = e.target.value ? parseInt(e.target.value) : null;
                            await api.assignLead(activeChat.id, val);
                            updateActiveChat({ assigned_to: val });
                          }}
                          className={cn("flex-1 px-2.5 py-1.5 rounded-lg text-xs border outline-none", darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200 text-slate-900")}
                        >
                          <option value="">Sin asignar</option>
                          {agents.map((a: any) => (
                            <option key={a.id} value={a.id}>{a.name} ({a.member_label || 'Agente'})</option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Custom Fields */}
                    {customFieldDefs.length > 0 && (
                      <div className="px-5 py-3">
                        <div className="flex items-center justify-between mb-2">
                          <span className={cn("text-xs font-medium", darkMode ? "text-slate-400" : "text-slate-500")}>Campos personalizados</span>
                          <button onClick={async () => {
                            setCfSaving(true);
                            try { await api.saveLeadCustomFields(activeChat.id, customFieldValues); }
                            catch {} finally { setCfSaving(false); }
                          }} disabled={cfSaving} className={cn("text-xs px-2 py-1 rounded-lg transition-colors", darkMode ? "text-indigo-400 hover:bg-indigo-500/10" : "text-indigo-600 hover:bg-indigo-50")}>
                            {cfSaving ? 'Guardando...' : 'Guardar'}
                          </button>
                        </div>
                        <div className="space-y-2">
                          {customFieldDefs.map((f: any) => (
                            <div key={f.id}>
                              <label className={cn("block text-[11px] mb-1", darkMode ? "text-slate-500" : "text-slate-400")}>{f.name}{f.required ? ' *' : ''}</label>
                              {f.field_type === 'text' || f.field_type === 'number' ? (
                                <input type={f.field_type} value={customFieldValues[f.id] || ''} onChange={e => setCustomFieldValues(v => ({...v, [f.id]: e.target.value}))}
                                  className={cn("w-full px-2.5 py-1.5 rounded-lg text-xs border outline-none", darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200 text-slate-900")} />
                              ) : f.field_type === 'select' ? (
                                <select value={customFieldValues[f.id] || ''} onChange={e => setCustomFieldValues(v => ({...v, [f.id]: e.target.value}))}
                                  className={cn("w-full px-2.5 py-1.5 rounded-lg text-xs border outline-none", darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200 text-slate-900")}>
                                  <option value="">Seleccionar...</option>
                                  {(f.options ? JSON.parse(f.options) : []).map((o: string) => <option key={o} value={o}>{o}</option>)}
                                </select>
                              ) : f.field_type === 'date' ? (
                                <input type="date" value={customFieldValues[f.id] || ''} onChange={e => setCustomFieldValues(v => ({...v, [f.id]: e.target.value}))}
                                  className={cn("w-full px-2.5 py-1.5 rounded-lg text-xs border outline-none", darkMode ? "bg-slate-800 border-slate-700 text-white" : "bg-white border-slate-200 text-slate-900")} />
                              ) : f.field_type === 'checkbox' ? (
                                <label className="flex items-center gap-2 cursor-pointer">
                                  <input type="checkbox" checked={customFieldValues[f.id] === 'true'} onChange={e => setCustomFieldValues(v => ({...v, [f.id]: String(e.target.checked)}))} className="w-4 h-4 rounded accent-indigo-600" />
                                  <span className={cn("text-xs", darkMode ? "text-slate-300" : "text-slate-700")}>Sí</span>
                                </label>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  </div>
                  </div>
                </div>
              )}

              {/* ── Conversación ── */}
              {panelTab === 'conversacion' && (
                <div className="flex-1 flex flex-col overflow-hidden">
                <div className="max-w-7xl mx-auto w-full flex flex-col flex-1 overflow-hidden">

                  {/* Controls bar */}
                  <div className={cn("px-3 py-2 border-b flex items-center gap-2 shrink-0 flex-wrap", darkMode ? "border-slate-700 bg-slate-800/50" : "border-slate-200 bg-slate-50")}>
                    <button
                      onClick={toggleHumanMode}
                      className={cn(
                        "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors border",
                        activeChat.humanMode || activeChat.human_mode
                          ? darkMode ? "bg-amber-500/20 border-amber-500/30 text-amber-300" : "bg-amber-50 border-amber-200 text-amber-700"
                          : darkMode ? "bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      {activeChat.humanMode || activeChat.human_mode ? <User className="w-3 h-3" /> : <Bot className="w-3 h-3" />}
                      {activeChat.humanMode || activeChat.human_mode ? 'Modo Humano' : 'Modo IA'}
                    </button>
                    {(activeChat.payment_pending || pagoRequerido) && (
                      <button
                        onClick={handleVerifyPayment}
                        disabled={verifyingPayment}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors border border-emerald-500 disabled:opacity-60"
                      >
                        {verifyingPayment
                          ? <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          : <CreditCard className="w-3 h-3" />}
                        Verificar Pago
                      </button>
                    )}
                    {isUpdatingAudience && (
                      <div className="w-3 h-3 border-2 border-amber-500 border-t-transparent rounded-full animate-spin ml-auto" />
                    )}
                  </div>

                  {/* Messages */}
                  <div ref={messagesContainerRef} className={cn("flex-1 overflow-y-auto px-4 py-3", darkMode ? "bg-slate-950/30" : "bg-[#f5f5f5]")}>
                    {activeMessages.length === 0 ? (
                      <div className="flex items-center justify-center h-full">
                        <p className={cn("text-sm italic", darkMode ? "text-slate-600" : "text-slate-400")}>Sin mensajes aún</p>
                      </div>
                    ) : (() => {
                      const leadAvatarBg = getAvatarColors(activeChat.name || 'A')[0];
                      let lastDay = '';
                      const nodes: React.ReactNode[] = [];

                      activeMessages.forEach((msg: any, idx: number) => {
                        const isUser = msg.role === 'user';
                        const isHumanOp = msg.source === 'human';
                        const dayLabel = msg.created_at ? formatDayLabel(msg.created_at) : '';

                        // Date separator
                        if (dayLabel && dayLabel !== lastDay) {
                          lastDay = dayLabel;
                          nodes.push(
                            <div key={`day-${idx}`} className="flex items-center gap-3 my-4">
                              <div className={cn("flex-1 h-px", darkMode ? "bg-slate-700" : "bg-slate-200")} />
                              <span className={cn("text-[11px] font-medium px-2", darkMode ? "text-slate-500" : "text-slate-400")}>{dayLabel}</span>
                              <div className={cn("flex-1 h-px", darkMode ? "bg-slate-700" : "bg-slate-200")} />
                            </div>
                          );
                        }

                        // File message
                        if (msg.content?.startsWith('[ARCHIVO:')) {
                          try {
                            const match = msg.content.match(/\[ARCHIVO:(.*?)\]/);
                            if (match) {
                              const fd = JSON.parse(match[1]);
                              const isImg = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(fd.t);
                              nodes.push(
                                <div key={idx} className={`flex items-end gap-2 mb-2 ${isUser ? 'flex-row' : 'flex-row-reverse'}`}>
                                  {/* Avatar */}
                                  {isUser ? (
                                    <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mb-1", leadAvatarBg)}>
                                      {activeChat.name.charAt(0).toUpperCase()}
                                    </div>
                                  ) : companyAvatarUrl ? (
                                    <img src={companyAvatarUrl} alt="" className="w-7 h-7 rounded-full object-cover shrink-0 mb-1" />
                                  ) : (
                                    <div className="w-7 h-7 rounded-full bg-teal-500 flex items-center justify-center text-[11px] font-bold text-white shrink-0 mb-1">
                                      {agentName.charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  <div className={cn("max-w-[75%] rounded-2xl px-3 py-2", isUser ? darkMode ? "bg-slate-700 text-slate-100" : "bg-white text-slate-800 shadow-sm" : "bg-teal-500 text-white")}>
                                    {isImg ? (
                                      <a href={fd.u} target="_blank" rel="noopener noreferrer">
                                        <img src={fd.u} alt={fd.n} className="rounded-lg max-w-full max-h-48 object-contain" />
                                      </a>
                                    ) : (
                                      <a href={fd.u} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2">
                                        <FileText className="w-4 h-4 shrink-0" />
                                        <span className="text-xs underline truncate max-w-[180px]">{fd.n}</span>
                                      </a>
                                    )}
                                    <p className="text-[10px] opacity-60 mt-1 text-right">{formatMsgTime(msg.created_at)}</p>
                                  </div>
                                </div>
                              );
                              return;
                            }
                          } catch { /* fall through */ }
                        }

                        nodes.push(
                          <div key={idx} className={`flex items-end gap-2 mb-2 group ${isUser ? 'flex-row' : 'flex-row-reverse'}`}>
                            {/* Avatar */}
                            {isUser ? (
                              <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mb-1", leadAvatarBg)}>
                                {activeChat.name.charAt(0).toUpperCase()}
                              </div>
                            ) : isHumanOp ? (
                              <div className="w-7 h-7 rounded-full bg-amber-500 flex items-center justify-center text-[11px] font-bold text-white shrink-0 mb-1">H</div>
                            ) : companyAvatarUrl ? (
                              <img src={companyAvatarUrl} alt="" className="w-7 h-7 rounded-full object-cover shrink-0 mb-1" />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-teal-500 flex items-center justify-center text-[11px] font-bold text-white shrink-0 mb-1">
                                {agentName.charAt(0).toUpperCase()}
                              </div>
                            )}
                            {/* Bubble */}
                            <div className={cn(
                              "max-w-[75%] rounded-2xl px-3.5 py-2.5 text-sm relative",
                              isUser
                                ? darkMode ? "bg-slate-700 text-slate-100 rounded-bl-sm" : "bg-white text-slate-800 shadow-sm rounded-bl-sm"
                                : isHumanOp
                                  ? "bg-amber-500 text-white rounded-br-sm"
                                  : "bg-teal-500 text-white rounded-br-sm"
                            )}>
                              {editingMsgId === msg.id ? (
                                <div className="flex flex-col gap-2">
                                  <textarea value={editingMsgContent} onChange={e => setEditingMsgContent(e.target.value)}
                                    className="w-full px-2 py-1 bg-white/20 rounded text-sm outline-none resize-none min-h-[60px]" rows={3} />
                                  <div className="flex gap-1 justify-end">
                                    <button onClick={() => handleSaveEditMessage(msg.id)} className="px-2 py-0.5 bg-white/30 rounded text-xs hover:bg-white/40 font-medium">Guardar</button>
                                    <button onClick={() => { setEditingMsgId(null); setEditingMsgContent(''); }} className="px-2 py-0.5 text-xs opacity-60 hover:opacity-100">✕</button>
                                  </div>
                                </div>
                              ) : (
                                <p className="leading-relaxed break-words whitespace-pre-wrap text-[13px]">{renderContent(msg.content, darkMode)}</p>
                              )}
                              <div className={`flex items-center gap-1 mt-1 ${isUser ? 'justify-start' : 'justify-end'}`}>
                                {isHumanOp && <span className="text-[9px] opacity-70 font-medium">Operador</span>}
                                <span className="text-[10px] opacity-50">{formatMsgTime(msg.created_at)}</span>
                              </div>
                              {!isUser && editingMsgId !== msg.id && (
                                <div className="absolute -top-1 left-1 opacity-0 group-hover:opacity-100 transition-opacity flex gap-0.5">
                                  <button onClick={() => { setEditingMsgId(msg.id); setEditingMsgContent(msg.content); }} className="p-0.5 bg-black/20 rounded hover:bg-black/30">
                                    <Pencil className="w-2.5 h-2.5" />
                                  </button>
                                  <button onClick={() => handleDeleteMessage(msg.id)} className="p-0.5 bg-black/20 rounded hover:bg-rose-500">
                                    <Trash2 className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      });
                      return nodes;
                    })()}
                    {isTyping && (
                      <div className="flex items-end gap-2 flex-row-reverse mb-2">
                        {companyAvatarUrl ? (
                          <img src={companyAvatarUrl} alt="" className="w-7 h-7 rounded-full object-cover shrink-0 mb-1" />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-teal-500 flex items-center justify-center text-[11px] font-bold text-white shrink-0 mb-1">
                            {agentName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="px-4 py-3 bg-teal-500 rounded-2xl rounded-br-sm">
                          <div className="flex gap-1">
                            {[0, 150, 300].map(d => (
                              <div key={d} className="w-1.5 h-1.5 bg-white/70 rounded-full animate-bounce" style={{ animationDelay: `${d}ms` }} />
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>


                  {/* File picker */}
                  {showFilePicker && (
                    <div ref={filePickerRef} className={cn("border-t max-h-48 overflow-y-auto shrink-0", darkMode ? "border-slate-700 bg-slate-800" : "border-slate-200 bg-white")}>
                      {pickerLoading ? (
                        <div className="p-4 text-center"><div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" /></div>
                      ) : pickerFiles.length === 0 ? (
                        <p className={cn("p-4 text-sm text-center", darkMode ? "text-slate-400" : "text-slate-500")}>Sin archivos subidos</p>
                      ) : pickerFiles.map((file: any) => (
                        <button key={file.id} onClick={() => handleSendFile(file)} disabled={!!sendingFileId}
                          className={cn("w-full flex items-center gap-3 px-3 py-2.5 text-left border-b transition-colors text-sm last:border-b-0",
                            darkMode ? "border-slate-700 hover:bg-slate-700 text-slate-200" : "border-slate-100 hover:bg-slate-50 text-slate-700"
                          )}>
                          <FileText className="w-4 h-4 shrink-0 text-indigo-500" />
                          <span className="flex-1 truncate">{file.original_name}</span>
                          {sendingFileId === file.id && <div className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Message input */}
                  <div className={cn("p-3 border-t shrink-0", darkMode ? "border-slate-700 bg-slate-800/80" : "border-slate-200 bg-white")}>
                    <form onSubmit={handleSendMessage} className="flex gap-2 items-center">
                      <button type="button" onClick={openFilePicker} className={cn("p-2 rounded-lg transition-colors shrink-0", darkMode ? "text-slate-400 hover:bg-slate-700" : "text-slate-400 hover:bg-slate-100")}>
                        <Paperclip className="w-4 h-4" />
                      </button>
                      <input
                        value={inputValue}
                        onChange={e => setInputValue(e.target.value)}
                        placeholder="Escribe como operador..."
                        className={cn(
                          "flex-1 px-3 py-2 rounded-xl text-sm outline-none border transition-colors",
                          darkMode ? "bg-slate-700 border-slate-600 text-white placeholder-slate-400 focus:border-indigo-500" : "bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-indigo-400 focus:bg-white"
                        )}
                      />
                      <button type="submit" disabled={!inputValue.trim()}
                        className="p-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0">
                        <Send className="w-4 h-4" />
                      </button>
                    </form>

                  </div>

                </div>
                </div>
              )}

              {/* ── Resumen ── */}
              {panelTab === 'resumen' && (
                <div className="flex-1 overflow-y-auto p-5">
                <div className="max-w-7xl mx-auto w-full">
                  <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-4", darkMode ? "text-slate-500" : "text-slate-400")}>
                    Resumen de la conversación
                  </p>
                  {activeMessages.length === 0 ? (
                    <div className={cn("p-6 rounded-xl border text-center", darkMode ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-200")}>
                      <p className={cn("text-sm", darkMode ? "text-slate-500" : "text-slate-400")}>Sin mensajes para resumir.</p>
                    </div>
                  ) : summaryLoading ? (
                    <div className="flex items-center gap-3 p-4">
                      <div className={cn("w-5 h-5 border-2 border-t-transparent rounded-full animate-spin shrink-0", darkMode ? "border-slate-500" : "border-slate-300")} />
                      <p className={cn("text-sm", darkMode ? "text-slate-400" : "text-slate-500")}>Generando resumen con IA...</p>
                    </div>
                  ) : summaryData[activeChatId!] ? (
                    <div className={cn("p-5 rounded-xl border", darkMode ? "bg-slate-800 border-slate-700" : "bg-white border-slate-200")}>
                      <p className={cn("text-sm leading-relaxed", darkMode ? "text-slate-200" : "text-slate-700")}>{summaryData[activeChatId!]}</p>
                    </div>
                  ) : (
                    <div className={cn("p-6 rounded-xl border text-center", darkMode ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-200")}>
                      <p className={cn("text-sm", darkMode ? "text-slate-500" : "text-slate-400")}>No se pudo generar el resumen.</p>
                    </div>
                  )}
                  </div>
                </div>
              )}

              {/* ── Atribución (Sellia) ── */}
              {panelTab === 'atribucion' && (
                <div className="flex-1 overflow-y-auto p-5">
                <div className="max-w-7xl mx-auto w-full space-y-5">
                  {isUpdatingAudience ? (
                    <div className="flex items-center gap-3 p-4">
                      <div className={cn("w-5 h-5 border-2 border-t-transparent rounded-full animate-spin shrink-0", darkMode ? "border-amber-500" : "border-indigo-400")} />
                      <p className={cn("text-sm", darkMode ? "text-slate-400" : "text-slate-500")}>Analizando conversación con Sellia IA...</p>
                    </div>
                  ) : !activeChat.insights ? (
                    <div className={cn("p-8 rounded-xl border text-center", darkMode ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-200")}>
                      <Sparkles className={cn("w-8 h-8 mx-auto mb-3", darkMode ? "text-slate-600" : "text-slate-300")} />
                      <p className={cn("text-sm font-medium", darkMode ? "text-slate-400" : "text-slate-500")}>Sin mensajes aún para analizar.</p>
                    </div>
                  ) : (
                    <>
                      <div>
                        <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-2", darkMode ? "text-slate-500" : "text-slate-400")}>Oportunidades</p>
                        {(activeChat.insights.opportunities || []).length === 0
                          ? <p className={cn("text-xs italic", darkMode ? "text-slate-500" : "text-slate-400")}>Sin oportunidades detectadas</p>
                          : (activeChat.insights.opportunities || []).map((opp: string, i: number) => (
                            <div key={i} className={cn("flex items-start gap-2 text-sm p-2.5 rounded-lg border mb-1.5", darkMode ? "bg-emerald-500/10 border-emerald-500/20 text-slate-200" : "bg-emerald-50 border-emerald-100 text-slate-700")}>
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                              {opp}
                            </div>
                          ))}
                      </div>

                      <div>
                        <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-2", darkMode ? "text-slate-500" : "text-slate-400")}>Puntos de dolor</p>
                        <div className="flex flex-wrap gap-1.5">
                          {(activeChat.insights.painPoints || []).length === 0
                            ? <span className={cn("text-xs italic", darkMode ? "text-slate-500" : "text-slate-400")}>—</span>
                            : (activeChat.insights.painPoints || []).map((p: string, i: number) => (
                              <span key={i} className={cn("px-2.5 py-1 rounded text-xs font-medium border", darkMode ? "bg-rose-500/10 text-rose-300 border-rose-500/20" : "bg-rose-50 text-rose-700 border-rose-100")}>{p}</span>
                            ))}
                        </div>
                      </div>

                      <div>
                        <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-2", darkMode ? "text-slate-500" : "text-slate-400")}>Lo que busca</p>
                        {(activeChat.insights.needs || []).length === 0
                          ? <p className={cn("text-xs italic", darkMode ? "text-slate-500" : "text-slate-400")}>—</p>
                          : <ul className="space-y-1.5">
                            {(activeChat.insights.needs || []).map((n: string, i: number) => (
                              <li key={i} className={cn("text-sm flex items-start gap-2", darkMode ? "text-slate-300" : "text-slate-700")}>
                                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-1.5 shrink-0" />
                                {n}
                              </li>
                            ))}
                          </ul>}
                      </div>

                      <div>
                        <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-2 flex items-center gap-1", darkMode ? "text-slate-500" : "text-slate-400")}>
                          <Target className="w-3 h-3" /> Parámetros Lookalike
                        </p>
                        {[
                          { label: 'Meta Ads', value: activeChat.insights?.platformParams?.meta },
                          { label: 'Google Ads', value: activeChat.insights?.platformParams?.google },
                        ].map(({ label, value }) => (
                          <div key={label} className={cn("p-3 rounded-lg border mb-2", darkMode ? "bg-slate-800 border-slate-700" : "bg-slate-50 border-slate-200")}>
                            <p className={cn("text-[10px] font-bold mb-1", darkMode ? "text-slate-400" : "text-slate-500")}>{label}</p>
                            <p className={cn("text-xs", darkMode ? "text-slate-300" : "text-slate-700")}>{value || '—'}</p>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                  </div>
                </div>
              )}

              {/* ── Notas ── */}
              {panelTab === 'notas' && (
                <div className="flex-1 flex flex-col p-5">
                <div className="max-w-7xl mx-auto w-full flex flex-col flex-1">
                  <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-3", darkMode ? "text-slate-500" : "text-slate-400")}>Notas internas</p>
                  <textarea
                    value={leadNotes[activeChat.id] || ''}
                    onChange={e => setLeadNotes(prev => ({ ...prev, [activeChat.id]: e.target.value }))}
                    placeholder="Escribe notas sobre este lead (solo visible para tu equipo)..."
                    className={cn(
                      "flex-1 w-full p-3 rounded-xl border text-sm outline-none resize-none",
                      darkMode ? "bg-slate-800 border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500" : "bg-white border-slate-200 text-slate-700 placeholder-slate-400 focus:border-indigo-400"
                    )}
                  />
                  </div>
                </div>
              )}

              {/* ── Resultado ── */}
              {panelTab === 'resultado' && (
                <div className="flex-1 overflow-y-auto p-5">
                <div className="max-w-7xl mx-auto w-full space-y-5">

                  <div>
                    <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-3", darkMode ? "text-slate-500" : "text-slate-400")}>Estado del lead</p>
                    <div className="space-y-2">
                      {(['Nuevo', 'Calificado', 'En Negociación', 'Cerrado Ganado', 'Cerrado Perdido'] as ChatStatus[]).map(status => (
                        <button
                          key={status}
                          onClick={() => handleStatusChange(status)}
                          className={cn(
                            "w-full py-2.5 px-4 text-sm font-medium rounded-xl border text-left flex items-center justify-between transition-colors",
                            activeChat.status === status
                              ? darkMode ? "bg-indigo-500/15 border-indigo-500/30 text-indigo-300" : "bg-indigo-50 border-indigo-200 text-indigo-700"
                              : darkMode ? "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                          )}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className={cn("w-2 h-2 rounded-full shrink-0",
                              status === 'Nuevo' ? 'bg-blue-500' :
                              status === 'Calificado' ? 'bg-amber-500' :
                              status === 'En Negociación' ? 'bg-purple-500' :
                              status === 'Cerrado Ganado' ? 'bg-emerald-500' : 'bg-rose-500'
                            )} />
                            {status}
                          </span>
                          {activeChat.status === status && <Check className="w-4 h-4" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-3", darkMode ? "text-slate-500" : "text-slate-400")}>Control del agente</p>
                    <button
                      onClick={toggleHumanMode}
                      className={cn(
                        "w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-colors",
                        activeChat.humanMode || activeChat.human_mode
                          ? darkMode ? "bg-amber-500/10 border-amber-500/20 text-amber-300" : "bg-amber-50 border-amber-200 text-amber-700"
                          : darkMode ? "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      <span className="flex items-center gap-2 text-sm font-medium">
                        {activeChat.humanMode || activeChat.human_mode ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                        {activeChat.humanMode || activeChat.human_mode ? 'Modo Humano activo' : 'Modo IA activo'}
                      </span>
                      <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium",
                        activeChat.humanMode || activeChat.human_mode ? "bg-amber-100 text-amber-700" : darkMode ? "bg-slate-700 text-slate-400" : "bg-slate-100 text-slate-600"
                      )}>
                        {activeChat.humanMode || activeChat.human_mode ? 'Ceder a IA' : 'Tomar control'}
                      </span>
                    </button>
                  </div>

                  <div>
                    <p className={cn("text-[10px] font-bold uppercase tracking-wider mb-3 text-rose-500/80")}>Zona de peligro</p>
                    <button
                      onClick={() => {
                        if (confirm(`¿Eliminar "${activeChat.name}"? Esta acción no se puede deshacer.`)) {
                          handleDeleteChat(activeChat.id);
                          setPanelVisible(false); setTimeout(() => setPanelOpen(false), 300);
                        }
                      }}
                      className="w-full flex items-center gap-2 px-4 py-3 rounded-xl border border-rose-200 text-rose-600 bg-rose-50 hover:bg-rose-100 transition-colors text-sm font-medium"
                    >
                      <Trash2 className="w-4 h-4" />
                      Eliminar lead
                    </button>
                  </div>

                  </div>
                </div>
              )}

            </div>
          </div>
        </>
      )}

      {/* ── Sale Toast ── */}
      {saleToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] px-6 py-4 rounded-2xl shadow-2xl border bg-emerald-600 border-emerald-500 text-white text-sm font-semibold flex items-center gap-3 animate-bounce">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          {saleToast}
        </div>
      )}

    </div>
  );
}
