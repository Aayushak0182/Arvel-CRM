"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  Edit3,
  PackagePlus,
  Palette,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { CrmShell } from "@/components/layout/CrmShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  InputField,
  Modal,
  Pagination,
  SearchInput,
  SelectField,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { RESIN_CATEGORIES, RESIN_FINISHES, RESIN_TYPES } from "@/lib/constants";
import { formatCurrency } from "@/lib/utils";
import type { Product, ResinCategory, ResinFinish, ResinType } from "@/types/crm";

const PAGE_SIZE = 9;

export default function ManageCatalogPage() {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out">("all");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);

  const [stockModalProduct, setStockModalProduct] = useState<Product | null>(null);
  const [stockDelta, setStockDelta] = useState("5");
  const [stockReason, setStockReason] = useState<"restock" | "manual_adjustment" | "damage_loss">("restock");
  const [stockNotes, setStockNotes] = useState("");

  const [form, setForm] = useState({
    sku: "",
    name: "",
    category: RESIN_CATEGORIES[0] as ResinCategory,
    resin_type: RESIN_TYPES[0] as ResinType,
    finish: RESIN_FINISHES[0] as ResinFinish,
    dimensions: "",
    color_palette: "",
    curing_days: "7",
    price: "",
    cost_price: "",
    stock_quantity: "5",
    low_stock_threshold: "3",
    is_custom_order: false,
    is_active: true,
    image_url: "",
    description: "",
  });

  const loadProducts = useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      toast({ title: "Failed to load catalog", description: error.message, type: "error" });
      return;
    }
    setProducts((data || []) as Product[]);
  }, [toast]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (stockFilter === "low" && p.stock_quantity > p.low_stock_threshold) return false;
      if (stockFilter === "out" && p.stock_quantity > 0) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.color_palette || "").toLowerCase().includes(q)
      );
    });
  }, [products, categoryFilter, stockFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page]
  );

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock_quantity <= p.low_stock_threshold).length,
    [products]
  );

  function openCreate() {
    setEditing(null);
    setForm({
      sku: `ARV-${Math.floor(1000 + Math.random() * 9000)}`,
      name: "",
      category: RESIN_CATEGORIES[0],
      resin_type: RESIN_TYPES[0],
      finish: RESIN_FINISHES[0],
      dimensions: "",
      color_palette: "",
      curing_days: "7",
      price: "",
      cost_price: "0",
      stock_quantity: "5",
      low_stock_threshold: "3",
      is_custom_order: false,
      is_active: true,
      image_url: "",
      description: "",
    });
    setModalOpen(true);
  }

  function openEdit(p: Product) {
    setEditing(p);
    setForm({
      sku: p.sku,
      name: p.name,
      category: p.category,
      resin_type: p.resin_type,
      finish: p.finish,
      dimensions: p.dimensions || "",
      color_palette: p.color_palette || "",
      curing_days: String(p.curing_days),
      price: String(p.price),
      cost_price: String(p.cost_price),
      stock_quantity: String(p.stock_quantity),
      low_stock_threshold: String(p.low_stock_threshold),
      is_custom_order: p.is_custom_order,
      is_active: p.is_active,
      image_url: p.image_url || "",
      description: p.description || "",
    });
    setModalOpen(true);
  }

  async function handleImageUpload(file: File) {
    setUploadingImg(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "jpg";
      const path = `catalog/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await supabase.storage.from("arvel-media").upload(path, file);
      if (error) {
        toast({ title: "Image upload failed", description: error.message, type: "error" });
        return;
      }
      const { data } = supabase.storage.from("arvel-media").getPublicUrl(path);
      setForm((prev) => ({ ...prev, image_url: data.publicUrl }));
      toast({ title: "Artwork image uploaded", type: "success" });
    } finally {
      setUploadingImg(false);
    }
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    const payload = {
      sku: form.sku.trim().toUpperCase(),
      name: form.name.trim(),
      category: form.category,
      resin_type: form.resin_type,
      finish: form.finish,
      dimensions: form.dimensions.trim() || null,
      color_palette: form.color_palette.trim() || null,
      curing_days: Number(form.curing_days || 7),
      price: Number(form.price || 0),
      cost_price: Number(form.cost_price || 0),
      stock_quantity: Number(form.stock_quantity || 0),
      low_stock_threshold: Number(form.low_stock_threshold || 3),
      is_custom_order: form.is_custom_order,
      is_active: form.is_active,
      image_url: form.image_url.trim() || null,
      description: form.description.trim() || null,
    };

    if (editing) {
      const { error } = await supabase.from("products").update(payload).eq("id", editing.id);
      if (error) {
        toast({ title: "Update failed", description: error.message, type: "error" });
        return;
      }
      toast({ title: "Resin product updated", type: "success" });
    } else {
      const { error } = await supabase.from("products").insert(payload);
      if (error) {
        toast({ title: "Creation failed", description: error.message, type: "error" });
        return;
      }
      toast({ title: "Resin artwork added to catalog", type: "success" });
    }
    setModalOpen(false);
    loadProducts();
  }

  async function handleAdjustStock(e: React.FormEvent) {
    e.preventDefault();
    if (!stockModalProduct) return;
    const delta = Number(stockDelta);
    const nextQty = Math.max(0, stockModalProduct.stock_quantity + delta);

    const supabase = createClient();
    const { error: updErr } = await supabase
      .from("products")
      .update({ stock_quantity: nextQty })
      .eq("id", stockModalProduct.id);

    if (updErr) {
      toast({ title: "Stock update failed", description: updErr.message, type: "error" });
      return;
    }

    await supabase.from("inventory_logs").insert({
      product_id: stockModalProduct.id,
      change_amount: delta,
      previous_quantity: stockModalProduct.stock_quantity,
      new_quantity: nextQty,
      reason: stockReason,
      notes: stockNotes.trim() || null,
    });

    toast({ title: "Inventory adjusted", type: "success" });
    setStockModalProduct(null);
    setStockNotes("");
    loadProducts();
  }

  async function handleDelete(p: Product) {
    if (!confirm(`Remove "${p.name}" from catalog?`)) return;
    const supabase = createClient();
    const { error } = await supabase.from("products").delete().eq("id", p.id);
    if (error) {
      toast({ title: "Cannot delete product", description: error.message, type: "error" });
      return;
    }
    toast({ title: "Product deleted", type: "info" });
    loadProducts();
  }

  return (
    <CrmShell
      title="Manage Catalog — Resin Art Only"
      subtitle="Curated Epoxy River Tables, Geode Wall Art, Ocean Triptychs, Coasters & Custom Commissions"
      actions={
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" /> Add Resin Artwork
        </Button>
      }
    >
      <Card className="p-4 mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search resin piece, SKU, color palette..."
            className="flex-1 min-w-[220px]"
          />
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-xl border border-purple-100 bg-white px-3 text-sm"
          >
            <option value="all">All Resin Categories</option>
            {RESIN_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={stockFilter}
            onChange={(e) => {
              setStockFilter(e.target.value as "all" | "low" | "out");
              setPage(1);
            }}
            className="h-10 rounded-xl border border-purple-100 bg-white px-3 text-sm"
          >
            <option value="all">All Stock Levels</option>
            <option value="low">Low Stock ({lowStockCount})</option>
            <option value="out">Out of Stock</option>
          </select>
        </div>
        {lowStockCount > 0 && (
          <Badge className="bg-amber-50 text-amber-700 border-amber-200">
            <AlertTriangle className="h-3.5 w-3.5" /> {lowStockCount} Low Stock Alerts
          </Badge>
        )}
      </Card>

      {paged.length === 0 ? (
        <EmptyState
          icon={<Palette className="h-6 w-6" />}
          title="No Resin Artworks Found"
          description="Add ARVEL handcrafted resin art products or run supabase/seed.sql for the starter resin catalog."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add Resin Product
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {paged.map((p) => {
            const isLow = p.stock_quantity <= p.low_stock_threshold;
            return (
              <Card key={p.id} className="overflow-hidden flex flex-col">
                <div className="h-44 bg-gradient-to-br from-violet-100 via-purple-50 to-fuchsia-50 relative flex items-center justify-center">
                  {p.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image_url} alt={p.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="text-center px-4">
                      <Palette className="h-9 w-9 text-purple-400 mx-auto mb-1" />
                      <p className="text-[11px] font-semibold text-purple-600">{p.category}</p>
                    </div>
                  )}
                  <span className="absolute top-3 left-3 rounded-full bg-white/90 backdrop-blur px-2.5 py-0.5 text-[10px] font-bold text-purple-700">
                    {p.sku}
                  </span>
                  {p.is_custom_order && (
                    <span className="absolute top-3 right-3 rounded-full bg-violet-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                      Custom Commission
                    </span>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 leading-snug">{p.name}</h3>
                      <p className="text-sm font-extrabold text-purple-700 shrink-0">
                        {formatCurrency(p.price)}
                      </p>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {p.resin_type} · {p.finish} · {p.curing_days}d cure
                    </p>
                    {p.dimensions && (
                      <p className="text-[11px] text-slate-500 mt-0.5">Size: {p.dimensions}</p>
                    )}
                    {p.description && (
                      <p className="mt-2 text-xs text-slate-600 line-clamp-2">{p.description}</p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-purple-100/80 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge
                        className={
                          p.stock_quantity === 0
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : isLow
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }
                      >
                        <Boxes className="h-3 w-3" /> Stock: {p.stock_quantity}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setStockModalProduct(p);
                          setStockDelta("5");
                        }}
                        title="Adjust Stock"
                      >
                        <PackagePlus className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openEdit(p)}>
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => handleDelete(p)}>
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <div className="mt-5">
        <Card>
          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={filtered.length}
            onPageChange={setPage}
          />
        </Card>
      </div>

      {/* Add/Edit Resin Product Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Resin Artwork" : "Add Resin Art Product"}
        subtitle="Catalog is restricted exclusively to ARVEL resin art categories."
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label="Product Name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Amethyst Geode Resin Mirror"
            />
            <InputField
              label="SKU"
              required
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
            />
            <SelectField
              label="Resin Art Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as ResinCategory })}
            >
              {RESIN_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Resin Medium"
              value={form.resin_type}
              onChange={(e) => setForm({ ...form, resin_type: e.target.value as ResinType })}
            >
              {RESIN_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Surface Finish"
              value={form.finish}
              onChange={(e) => setForm({ ...form, finish: e.target.value as ResinFinish })}
            >
              {RESIN_FINISHES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </SelectField>
            <InputField
              label="Dimensions"
              value={form.dimensions}
              onChange={(e) => setForm({ ...form, dimensions: e.target.value })}
              placeholder="e.g. 24 x 36 in"
            />
            <InputField
              label="Selling Price"
              type="number"
              min={0}
              step="0.01"
              required
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
            />
            <InputField
              label="Cost Price"
              type="number"
              min={0}
              step="0.01"
              value={form.cost_price}
              onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
            />
            <InputField
              label="Stock Quantity"
              type="number"
              min={0}
              required
              value={form.stock_quantity}
              onChange={(e) => setForm({ ...form, stock_quantity: e.target.value })}
            />
            <InputField
              label="Curing Lead Time (Days)"
              type="number"
              min={0}
              value={form.curing_days}
              onChange={(e) => setForm({ ...form, curing_days: e.target.value })}
            />
          </div>

          <div className="flex items-end gap-3">
            <InputField
              label="Artwork Image URL"
              className="flex-1"
              value={form.image_url}
              onChange={(e) => setForm({ ...form, image_url: e.target.value })}
              placeholder="https://... or upload below"
            />
            <label className="inline-flex h-10 items-center gap-2 rounded-xl border border-purple-200 bg-purple-50 px-3 text-xs font-semibold text-purple-700 cursor-pointer hover:bg-purple-100">
              <Upload className="h-3.5 w-3.5" />
              {uploadingImg ? "Uploading..." : "Upload"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImageUpload(f);
                }}
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Description</span>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-purple-100 p-3 text-sm"
            />
          </label>

          <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_custom_order}
                onChange={(e) => setForm({ ...form, is_custom_order: e.target.checked })}
              />
              Made-to-Order Custom Resin Commission
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />
              Active in Studio Catalog
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? "Update Artwork" : "Save Resin Product"}</Button>
          </div>
        </form>
      </Modal>

      {/* Stock Adjustment Modal */}
      <Modal
        open={Boolean(stockModalProduct)}
        onClose={() => setStockModalProduct(null)}
        title={`Adjust Stock: ${stockModalProduct?.name || ""}`}
        subtitle={`Current Quantity: ${stockModalProduct?.stock_quantity ?? 0}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAdjustStock} className="space-y-4">
          <InputField
            label="Quantity Change (positive to add, negative to deduct)"
            type="number"
            required
            value={stockDelta}
            onChange={(e) => setStockDelta(e.target.value)}
          />
          <SelectField
            label="Reason"
            value={stockReason}
            onChange={(e) =>
              setStockReason(e.target.value as "restock" | "manual_adjustment" | "damage_loss")
            }
          >
            <option value="restock">Studio Batch Completed / Restock</option>
            <option value="manual_adjustment">Manual Inventory Audit</option>
            <option value="damage_loss">Curing Defect / Damage</option>
          </SelectField>
          <InputField
            label="Notes"
            value={stockNotes}
            onChange={(e) => setStockNotes(e.target.value)}
            placeholder="Batch # or audit details"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setStockModalProduct(null)}>
              Cancel
            </Button>
            <Button type="submit">Apply Adjustment</Button>
          </div>
        </form>
      </Modal>
    </CrmShell>
  );
}
