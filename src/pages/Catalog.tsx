import { useState, useEffect, useRef } from "react";
import {
  ShoppingBag, Plus, Trash2, Edit2, ToggleLeft, ToggleRight,
  X, Save, RefreshCw, CheckCircle2, AlertTriangle, Bot, Tag,
  Layers, Upload, FileText, Image, FileSpreadsheet,
  File, Download, Paperclip,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type Product = {
  id: number;
  name: string;
  description?: string;
  price?: number;
  category?: string;
  active: boolean;
  variants?: string;
  image_url?: string;
};

type CatalogFile = {
  id: number;
  original_name: string;
  file_type: string;
  mime_type: string;
  file_size: number;
  url_path: string;
  description: string;
  created_at: string;
};

const emptyForm = (): Omit<Product, "id"> => ({
  name: "",
  description: "",
  price: undefined,
  category: "",
  active: true,
  variants: "",
  image_url: "",
});

const CATEGORIES = ["Producto", "Servicio", "Suscripción", "Paquete", "Addon"];

const ALLOWED_TYPES = [
  "image/jpeg", "image/png", "image/webp", "image/gif",
  "application/pdf",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function FileIcon({ mimeType, size = 16 }: { mimeType: string; size?: number }) {
  const cls = `w-${size === 16 ? 4 : 5} h-${size === 16 ? 4 : 5}`;
  if (mimeType.startsWith("image/")) return <Image className={cn(cls, "text-purple-500")} />;
  if (mimeType === "application/pdf") return <FileText className={cn(cls, "text-red-500")} />;
  if (mimeType.includes("excel") || mimeType.includes("spreadsheet")) return <FileSpreadsheet className={cn(cls, "text-emerald-500")} />;
  return <File className={cn(cls, "text-slate-400")} />;
}

export default function Catalog() {
  const [dm, setDm] = useState(() => localStorage.getItem("theme") === "dark");
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("Todos");

  // Files state
  const [files, setFiles] = useState<CatalogFile[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingFileId, setDeletingFileId] = useState<number | null>(null);
  const [fileDesc, setFileDesc] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sync = () => setDm(localStorage.getItem("theme") === "dark");
    window.addEventListener("storage", sync);
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => { window.removeEventListener("storage", sync); obs.disconnect(); };
  }, []);

  const load = async () => {
    setLoading(true);
    try { setProducts(await api.getCatalog()); }
    catch { /* ignore */ }
    finally { setLoading(false); }
  };

  const loadFiles = async () => {
    setFilesLoading(true);
    try {
      const res = await api.getBusinessFiles();
      // Filter only catalog-related files (all business files shown here)
      setFiles(res.files || []);
    } catch { /* ignore */ }
    finally { setFilesLoading(false); }
  };

  useEffect(() => { load(); loadFiles(); }, []);

  const showMsg = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 3500);
  };

  const openCreate = () => { setEditingId(null); setForm(emptyForm()); setShowModal(true); };
  const openEdit = (p: Product) => {
    setEditingId(p.id);
    setForm({ name: p.name, description: p.description || "", price: p.price, category: p.category || "", active: p.active, variants: p.variants || "", image_url: p.image_url || "" });
    setShowModal(true);
  };
  const closeModal = () => { setShowModal(false); setEditingId(null); };

  const handleSave = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const payload = { ...form, price: form.price !== undefined && form.price !== null ? String(form.price) : undefined };
      if (editingId) {
        const updated = await api.updateProduct(editingId, payload);
        setProducts(p => p.map(x => x.id === editingId ? { ...x, ...updated } : x));
        showMsg(true, "Producto actualizado.");
      } else {
        const created = await api.createProduct(payload);
        setProducts(p => [...p, created]);
        showMsg(true, "Producto creado.");
      }
      closeModal();
    } catch (e: any) { showMsg(false, e.message); }
    finally { setSaving(false); }
  };

  const handleToggle = async (p: Product) => {
    try {
      await api.updateProduct(p.id, { active: !p.active });
      setProducts(ps => ps.map(x => x.id === p.id ? { ...x, active: !x.active } : x));
    } catch (e: any) { showMsg(false, e.message); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("¿Eliminar este producto del catálogo?")) return;
    setDeletingId(id);
    try {
      await api.deleteProduct(id);
      setProducts(p => p.filter(x => x.id !== id));
      showMsg(true, "Producto eliminado.");
    } catch (e: any) { showMsg(false, e.message); }
    finally { setDeletingId(null); }
  };

  const handleSyncAI = async () => {
    setSyncing(true);
    try {
      const res = await api.syncCatalogToAI();
      showMsg(true, `Catálogo sincronizado con Sellia. (${res.synced ?? 0} productos activos)`);
    } catch (e: any) { showMsg(false, e.message); }
    finally { setSyncing(false); }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      showMsg(false, "Tipo de archivo no permitido. Usa PDF, imagen o Excel.");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      showMsg(false, "El archivo supera el límite de 20 MB.");
      return;
    }
    setUploading(true);
    try {
      await api.uploadBusinessFile(file, fileDesc || file.name);
      setFileDesc("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadFiles();
      showMsg(true, `"${file.name}" subido correctamente.`);
    } catch (e: any) { showMsg(false, e.message || "Error al subir el archivo."); }
    finally { setUploading(false); }
  };

  const handleDeleteFile = async (id: number) => {
    if (!confirm("¿Eliminar este archivo?")) return;
    setDeletingFileId(id);
    try {
      await api.deleteBusinessFile(id);
      setFiles(fs => fs.filter(f => f.id !== id));
      showMsg(true, "Archivo eliminado.");
    } catch (e: any) { showMsg(false, e.message); }
    finally { setDeletingFileId(null); }
  };

  const cats = ["Todos", ...Array.from(new Set(products.map(p => p.category).filter(Boolean))) as string[]];
  const filtered = products.filter(p => {
    const matchCat = filterCat === "Todos" || p.category === filterCat;
    const matchSearch = !search || p.name.toLowerCase().includes(search.toLowerCase()) || (p.description || "").toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const inputCls = cn("w-full px-3 py-2 rounded-lg text-sm border outline-none transition-all",
    dm ? "bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 focus:border-indigo-500"
      : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100");

  if (loading) return (
    <div className="flex-1 flex items-center justify-center h-64">
      <div className="w-8 h-8 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="space-y-5 w-full">
      {toast && (
        <div className={cn("fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium flex items-center gap-2",
          toast.ok ? "bg-emerald-600 text-white" : "bg-red-600 text-white")}>
          {toast.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {toast.text}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center shrink-0", dm ? "bg-emerald-500/15" : "bg-emerald-50")}>
              <ShoppingBag className="w-4 h-4 text-emerald-500" />
            </div>
            <h1 className={cn("text-xl font-bold", dm ? "text-white" : "text-slate-900")}>Catálogo de Productos</h1>
          </div>
          <p className={cn("text-sm ml-12", dm ? "text-slate-400" : "text-slate-500")}>
            {products.filter(p => p.active).length} activos de {products.length} productos · Sellia usa este catálogo para responder con precisión.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button onClick={handleSyncAI} disabled={syncing || products.length === 0}
            className={cn("flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition-all disabled:opacity-50",
              dm ? "border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/10" : "border-indigo-200 text-indigo-600 hover:bg-indigo-50 bg-white")}>
            {syncing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
            Sincronizar Sellia
          </button>
          <button onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold transition-all shadow-sm">
            <Plus className="w-4 h-4" /> Nuevo Producto
          </button>
        </div>
      </div>

      {/* Filters */}
      {products.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-3">
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar producto..."
            className={cn("flex-1 px-3 py-2 rounded-xl text-sm border outline-none",
              dm ? "bg-slate-900 border-slate-800 text-white placeholder:text-slate-500" : "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400")} />
          <div className="flex gap-1.5 flex-wrap">
            {cats.map(c => (
              <button key={c} onClick={() => setFilterCat(c)}
                className={cn("px-3 py-1.5 rounded-lg text-xs border transition-all",
                  filterCat === c
                    ? "bg-indigo-600 border-indigo-600 text-white"
                    : dm ? "border-slate-700 text-slate-400 hover:border-slate-600" : "border-slate-200 text-slate-600 hover:border-slate-300 bg-white")}>
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Empty state */}
      {products.length === 0 && (
        <div className={cn("rounded-xl border p-12 flex flex-col items-center gap-4", dm ? "bg-slate-900 border-slate-800" : "bg-white border-slate-200")}>
          <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center", dm ? "bg-slate-800" : "bg-slate-100")}>
            <ShoppingBag className={cn("w-6 h-6", dm ? "text-slate-500" : "text-slate-400")} />
          </div>
          <div className="text-center">
            <p className={cn("font-semibold", dm ? "text-white" : "text-slate-900")}>Sin productos todavía</p>
            <p className={cn("text-sm mt-1", dm ? "text-slate-400" : "text-slate-500")}>Agrega tus productos o servicios para que Sellia los conozca y los venda.</p>
          </div>
          <button onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold transition-all">
            <Plus className="w-4 h-4" /> Agregar producto
          </button>
        </div>
      )}

      {/* Product grid */}
      {filtered.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(p => (
            <div key={p.id} className={cn("rounded-xl border p-4 flex flex-col gap-3 transition-all",
              dm ? "bg-slate-900 border-slate-800 hover:border-slate-700" : "bg-white border-slate-200 hover:border-slate-300",
              !p.active && "opacity-60")}>
              <div className="flex items-start gap-3">
                <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-lg",
                  dm ? "bg-slate-800" : "bg-slate-100")}>
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.name} className="w-full h-full object-cover rounded-xl" />
                  ) : "📦"}
                </div>
                <div className="flex-1 min-w-0">
                  <p className={cn("font-semibold text-sm truncate", dm ? "text-white" : "text-slate-900")}>{p.name}</p>
                  {p.category && (
                    <span className={cn("inline-flex items-center gap-1 text-[10px] font-medium mt-0.5",
                      dm ? "text-slate-500" : "text-slate-400")}>
                      <Tag className="w-2.5 h-2.5" />{p.category}
                    </span>
                  )}
                </div>
                <button onClick={() => handleToggle(p)} className="shrink-0 transition-transform hover:scale-105">
                  {p.active
                    ? <ToggleRight className="w-7 h-7 text-indigo-500" />
                    : <ToggleLeft className={cn("w-7 h-7", dm ? "text-slate-600" : "text-slate-300")} />}
                </button>
              </div>

              {p.description && (
                <p className={cn("text-xs line-clamp-2", dm ? "text-slate-400" : "text-slate-500")}>{p.description}</p>
              )}

              {p.variants && (
                <div className={cn("flex items-center gap-1.5 text-xs", dm ? "text-slate-500" : "text-slate-400")}>
                  <Layers className="w-3 h-3" />
                  <span className="truncate">{p.variants}</span>
                </div>
              )}

              <div className="flex items-center justify-between mt-auto pt-2">
                {p.price !== undefined && p.price !== null ? (
                  <span className={cn("font-bold text-sm", dm ? "text-emerald-400" : "text-emerald-700")}>
                    ${Number(p.price).toLocaleString('es-CL', { maximumFractionDigits: 0 })}
                  </span>
                ) : <span />}
                <div className="flex items-center gap-1">
                  <button onClick={() => openEdit(p)}
                    className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:text-white hover:bg-slate-800" : "text-slate-400 hover:text-slate-900 hover:bg-slate-100")}>
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => handleDelete(p.id)} disabled={deletingId === p.id}
                    className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-600 hover:text-rose-400 hover:bg-rose-500/10" : "text-slate-300 hover:text-rose-600 hover:bg-rose-50")}>
                    {deletingId === p.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {filtered.length === 0 && products.length > 0 && (
        <p className={cn("text-sm text-center py-8", dm ? "text-slate-500" : "text-slate-400")}>
          Sin resultados para "{search}"
        </p>
      )}

      {/* ─── Archivos del catálogo ─── */}
      <div className={cn("rounded-2xl border", dm ? "border-slate-800 bg-slate-900/50" : "border-slate-200 bg-white")}>
        {/* Section header */}
        <div className={cn("px-5 py-4 border-b", dm ? "border-slate-800" : "border-slate-100")}>
          <div className="flex items-center gap-3 mb-3">
            <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0", dm ? "bg-violet-500/15" : "bg-violet-50")}>
              <Paperclip className="w-4 h-4 text-violet-500" />
            </div>
            <div>
              <p className={cn("font-semibold text-sm", dm ? "text-white" : "text-slate-900")}>Archivos del catálogo</p>
              <p className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>
                PDFs, imágenes y Excel que Sellia puede enviar por WhatsApp · {files.length} archivo{files.length !== 1 ? "s" : ""}
              </p>
            </div>
          </div>
          {/* Upload row: description + button */}
          <div className="flex items-center gap-2">
            <input
              value={fileDesc}
              onChange={e => setFileDesc(e.target.value)}
              placeholder='Descripción para Sellia, ej: "carta de menú", "lista de precios autos 2026"'
              className={cn(
                "flex-1 px-3 py-2 rounded-xl text-xs border outline-none transition-all",
                dm
                  ? "bg-slate-800 border-slate-700 text-white placeholder:text-slate-500 focus:border-violet-500"
                  : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-violet-400 focus:bg-white"
              )}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.xls,.xlsx,.doc,.docx"
              className="hidden"
              onChange={handleFileUpload}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition-all disabled:opacity-50 shrink-0",
                dm ? "border-violet-500/30 text-violet-400 hover:bg-violet-500/10" : "border-violet-200 text-violet-600 hover:bg-violet-50 bg-white"
              )}
            >
              {uploading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              {uploading ? "Subiendo..." : "Subir archivo"}
            </button>
          </div>
        </div>

        {/* Hint */}
        <div className={cn("mx-5 mt-4 px-4 py-3 rounded-xl text-xs flex items-start gap-2", dm ? "bg-violet-500/10 text-violet-300" : "bg-violet-50 text-violet-700")}>
          <Bot className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            Sube tu carta de menú, catálogo de autos, lista de precios o cualquier documento. Sellia podrá enviárselo al cliente por WhatsApp cuando lo solicite.
            Soporta <strong>PDF, imágenes (JPG, PNG, WebP)</strong> y <strong>Excel (.xlsx, .xls)</strong>.
          </span>
        </div>

        {/* File list */}
        <div className="p-5">
          {filesLoading ? (
            <div className={cn("flex items-center justify-center py-8 gap-2", dm ? "text-slate-500" : "text-slate-400")}>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span className="text-sm">Cargando archivos...</span>
            </div>
          ) : files.length === 0 ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "border-2 border-dashed rounded-xl p-10 flex flex-col items-center gap-3 cursor-pointer transition-colors",
                dm ? "border-slate-700 hover:border-violet-500/50 text-slate-500" : "border-slate-200 hover:border-violet-300 text-slate-400"
              )}
            >
              <Upload className="w-8 h-8 opacity-40" />
              <div className="text-center">
                <p className="text-sm font-medium">Arrastra o haz clic para subir</p>
                <p className="text-xs mt-1">PDF, JPG, PNG, WebP, Excel — máx. 20 MB</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {files.map(f => (
                <div
                  key={f.id}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-xl border transition-colors",
                    dm ? "border-slate-800 hover:border-slate-700 bg-slate-800/40" : "border-slate-100 hover:border-slate-200 bg-slate-50"
                  )}
                >
                  {/* Icon + preview for images */}
                  <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center shrink-0 overflow-hidden", dm ? "bg-slate-700" : "bg-white border border-slate-200")}>
                    {f.mime_type.startsWith("image/") ? (
                      <img
                        src={f.url_path}
                        alt={f.original_name}
                        className="w-full h-full object-cover"
                        onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                      />
                    ) : (
                      <FileIcon mimeType={f.mime_type} />
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className={cn("text-sm font-medium truncate", dm ? "text-white" : "text-slate-900")}>{f.original_name}</p>
                    <p className={cn("text-xs", dm ? "text-slate-500" : "text-slate-400")}>
                      {formatBytes(f.file_size)} · {new Date(f.created_at).toLocaleDateString("es-CL")}
                    </p>
                    {f.description && f.description !== f.original_name && (
                      <p className={cn("text-[10px] mt-0.5 truncate italic", dm ? "text-violet-400" : "text-violet-600")}>
                        "{f.description}"
                      </p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    <a
                      href={f.url_path}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Ver / descargar"
                      className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-400 hover:text-indigo-400 hover:bg-indigo-500/10" : "text-slate-400 hover:text-indigo-600 hover:bg-indigo-50")}
                    >
                      <Download className="w-4 h-4" />
                    </a>
                    <button
                      onClick={() => handleDeleteFile(f.id)}
                      disabled={deletingFileId === f.id}
                      title="Eliminar"
                      className={cn("p-1.5 rounded-lg transition-colors", dm ? "text-slate-600 hover:text-rose-400 hover:bg-rose-500/10" : "text-slate-300 hover:text-rose-600 hover:bg-rose-50")}
                    >
                      {deletingFileId === f.id ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              ))}

              {/* Upload more */}
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className={cn(
                  "w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-dashed text-xs font-medium transition-colors disabled:opacity-50 mt-1",
                  dm ? "border-slate-700 text-slate-500 hover:border-slate-600 hover:text-slate-300" : "border-slate-200 text-slate-400 hover:border-slate-300 hover:text-slate-600"
                )}
              >
                <Upload className="w-3.5 h-3.5" />
                {uploading ? "Subiendo..." : "Subir otro archivo"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className={cn("w-full max-w-lg rounded-2xl shadow-2xl max-h-[90vh] flex flex-col", dm ? "bg-slate-900 border border-slate-800" : "bg-white")}>
            <div className={cn("flex items-center justify-between px-6 py-4 border-b shrink-0", dm ? "border-slate-800" : "border-slate-200")}>
              <h2 className={cn("font-bold text-base", dm ? "text-white" : "text-slate-900")}>
                {editingId ? "Editar producto" : "Nuevo producto"}
              </h2>
              <button onClick={closeModal} className={cn("p-1.5 rounded-lg", dm ? "text-slate-400 hover:text-white" : "text-slate-400 hover:text-slate-900")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 px-6 py-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Nombre *</label>
                  <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    placeholder="Ej: Plan Premium Mensual" className={inputCls} />
                </div>
                <div>
                  <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Precio (opcional)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={form.price !== undefined && form.price !== null ? Number(form.price).toLocaleString('es-CL', { maximumFractionDigits: 0 }) : ''}
                    onChange={e => {
                      const raw = e.target.value.replace(/\./g, '').replace(/,/g, '').replace(/[^\d]/g, '');
                      setForm(f => ({ ...f, price: raw ? Number(raw) : undefined }));
                    }}
                    placeholder="Ej: 25.000"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Categoría</label>
                  <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                    className={cn(inputCls, "cursor-pointer")}>
                    <option value="">Sin categoría</option>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Descripción</label>
                  <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    rows={3} placeholder="Describe el producto o servicio..."
                    className={cn(inputCls, "resize-none")} />
                </div>
                <div className="col-span-2">
                  <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>Variantes / opciones</label>
                  <input value={form.variants} onChange={e => setForm(f => ({ ...f, variants: e.target.value }))}
                    placeholder="Ej: Mensual, Trimestral, Anual" className={inputCls} />
                  <p className={cn("text-[10px] mt-1", dm ? "text-slate-600" : "text-slate-400")}>Separadas por coma</p>
                </div>
                <div className="col-span-2">
                  <label className={cn("block text-xs font-semibold mb-1.5", dm ? "text-slate-300" : "text-slate-700")}>URL de imagen (opcional)</label>
                  <input value={form.image_url} onChange={e => setForm(f => ({ ...f, image_url: e.target.value }))}
                    placeholder="https://..." className={inputCls} />
                </div>
              </div>
            </div>
            <div className={cn("flex items-center justify-between gap-3 px-6 py-4 border-t shrink-0", dm ? "border-slate-800" : "border-slate-200")}>
              <div className="flex items-center gap-2">
                <span className={cn("text-xs", dm ? "text-slate-400" : "text-slate-500")}>Visible para Sellia:</span>
                <button onClick={() => setForm(f => ({ ...f, active: !f.active }))}>
                  {form.active
                    ? <ToggleRight className="w-8 h-8 text-indigo-500" />
                    : <ToggleLeft className={cn("w-8 h-8", dm ? "text-slate-600" : "text-slate-300")} />}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={closeModal}
                  className={cn("px-4 py-2 rounded-lg text-sm transition-colors", dm ? "text-slate-400 hover:text-white" : "text-slate-500 hover:text-slate-900")}>
                  Cancelar
                </button>
                <button onClick={handleSave} disabled={saving || !form.name.trim()}
                  className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-sm font-semibold transition-all">
                  {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  {editingId ? "Guardar" : "Crear"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
