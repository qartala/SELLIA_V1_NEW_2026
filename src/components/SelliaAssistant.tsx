import { useState, useRef, useEffect } from 'react';
import { X, Send, Loader2, RotateCcw, Maximize2, Minimize2 } from 'lucide-react';
import { cn } from '../lib/utils';
import chameleonImg from '../assets/chameleon.webp';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const SUGGESTED = [
  '¿Qué paquetes o servicios debería crear?',
  '¿Qué promociones puedo lanzar esta semana?',
  '¿Qué oportunidades de venta tengo ahora mismo?',
  'Dame un resumen del estado actual del negocio',
];

export default function SelliaAssistant({ darkMode = false }: { darkMode?: boolean }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [open, messages]);

  // Close expanded on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape' && expanded) setExpanded(false); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [expanded]);

  const send = async (text?: string) => {
    const content = (text || input).trim();
    if (!content || loading) return;
    setInput('');

    const newMessages: Message[] = [...messages, { role: 'user', content }];
    setMessages(newMessages);
    setLoading(true);

    try {
      const token = localStorage.getItem('sellia_token');
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ messages: newMessages }),
      });
      const data = await res.json();
      setMessages(prev => [...prev, { role: 'assistant', content: data.reply || 'Sin respuesta.' }]);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Error al conectar con Sellia.' }]);
    } finally {
      setLoading(false);
    }
  };

  const dm = darkMode;

  const chatContent = (isExpanded: boolean) => (
    <>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 shrink-0">
        <div className="flex items-center gap-2">
          <img src={chameleonImg} alt="Sellia" className="w-6 h-6 object-contain" />
          <span className="text-sm font-semibold text-white">Sellia</span>
          <span className="text-[10px] text-indigo-200 bg-white/20 px-1.5 py-0.5 rounded-full">Consultor</span>
        </div>
        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              onClick={() => setMessages([])}
              className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
              title="Nueva conversación"
            >
              <RotateCcw className="w-3.5 h-3.5 text-white/80" />
            </button>
          )}
          <button
            onClick={() => setExpanded(e => !e)}
            className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
            title={isExpanded ? 'Minimizar' : 'Expandir'}
          >
            {isExpanded
              ? <Minimize2 className="w-3.5 h-3.5 text-white/80" />
              : <Maximize2 className="w-3.5 h-3.5 text-white/80" />
            }
          </button>
          <button
            onClick={() => { setOpen(false); setExpanded(false); }}
            className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
          >
            <X className="w-4 h-4 text-white" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className={cn(
        'flex-1 overflow-y-auto p-4 space-y-3 min-h-0',
        isExpanded ? 'text-sm' : 'text-xs',
      )}>
        {messages.length === 0 && (
          <div className="space-y-3">
            <p className={cn('text-center px-2', isExpanded ? 'text-sm' : 'text-xs', dm ? 'text-slate-400' : 'text-slate-500')}>
              Conversa con Sellia
            </p>
            <div className="space-y-2">
              {SUGGESTED.map(s => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className={cn(
                    'w-full text-left px-3 py-2 rounded-xl border transition-colors',
                    isExpanded ? 'text-sm' : 'text-xs',
                    dm
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
            {m.role === 'assistant' && (
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center mr-2 mt-0.5 shrink-0 overflow-hidden p-0.5">
                <img src={chameleonImg} alt="Sellia" className="w-full h-full object-contain" />
              </div>
            )}
            <div className={cn(
              'px-3 py-2 rounded-2xl leading-relaxed whitespace-pre-wrap',
              isExpanded ? 'max-w-[80%] text-sm' : 'max-w-[78%] text-xs',
              m.role === 'user'
                ? 'bg-gradient-to-br from-indigo-600 to-purple-600 text-white rounded-br-sm'
                : dm
                  ? 'bg-slate-800 text-slate-200 rounded-bl-sm'
                  : 'bg-slate-100 text-slate-800 rounded-bl-sm',
            )}>
              {m.content}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center mr-2 shrink-0 p-0.5">
              <img src={chameleonImg} alt="Sellia" className="w-full h-full object-contain" />
            </div>
            <div className={cn(
              'px-3 py-2 rounded-2xl rounded-bl-sm flex items-center gap-1.5',
              dm ? 'bg-slate-800' : 'bg-slate-100',
            )}>
              <Loader2 className="w-3 h-3 animate-spin text-slate-400" />
              <span className={cn('text-slate-400', isExpanded ? 'text-sm' : 'text-xs')}>Analizando...</span>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className={cn('px-3 py-2.5 border-t shrink-0', dm ? 'border-slate-800' : 'border-slate-100')}>
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
            placeholder="Conversa con Sellia..."
            className={cn(
              'flex-1 px-3 py-2 rounded-xl border outline-none transition-all',
              isExpanded ? 'text-sm' : 'text-xs',
              dm
                ? 'bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500'
                : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white',
            )}
          />
          <button
            onClick={() => send()}
            disabled={!input.trim() || loading}
            className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 flex items-center justify-center disabled:opacity-40 hover:from-indigo-500 hover:to-purple-500 transition-all shrink-0"
          >
            <Send className="w-3.5 h-3.5 text-white" />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Floating bubble */}
      <button
        onClick={() => setOpen(o => !o)}
        className={cn(
          'fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full shadow-xl flex items-center justify-center transition-all duration-200',
          'bg-gradient-to-br from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500',
          open ? 'scale-90 opacity-80' : 'scale-100 hover:scale-105',
        )}
        title="Sellia — Tu consultor de negocio"
      >
        {open
          ? <X className="w-6 h-6 text-white" />
          : <img src={chameleonImg} alt="Sellia" className="w-10 h-10 object-contain" />
        }
      </button>

      {/* Compact chat panel */}
      {open && !expanded && (
        <div className={cn(
          'fixed bottom-24 right-6 z-50 w-80 sm:w-96 rounded-2xl shadow-2xl flex flex-col overflow-hidden border',
          dm ? 'bg-[#0f1117] border-slate-800' : 'bg-white border-slate-200',
        )} style={{ maxHeight: '70vh' }}>
          {chatContent(false)}
        </div>
      )}

      {/* Expanded modal with backdrop blur */}
      {open && expanded && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
            onClick={() => setExpanded(false)}
          />
          {/* Centered modal */}
          <div className={cn(
            'fixed z-50 inset-4 sm:inset-8 md:inset-16 lg:inset-24 rounded-2xl shadow-2xl flex flex-col overflow-hidden border',
            dm ? 'bg-[#0f1117] border-slate-800' : 'bg-white border-slate-200',
          )}>
            {chatContent(true)}
          </div>
        </>
      )}
    </>
  );
}
