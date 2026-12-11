"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckboxField } from "@/components/forms/checkbox-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateProductAction } from "@/server/actions/admin/ebook";

export interface EditableProduct {
  id: string;
  title: string;
  subtitle: string;
  price_fcfa: number;
  compare_at_price_fcfa: number | null;
  purchase_url: string | null;
  file_info: string;
  is_active: boolean;
}

export function ProductForm({ product }: { product: EditableProduct }) {
  const [v, setV] = useState({
    title: product.title,
    subtitle: product.subtitle,
    priceFcfa: String(product.price_fcfa),
    compareAtFcfa: product.compare_at_price_fcfa == null ? "" : String(product.compare_at_price_fcfa),
    purchaseUrl: product.purchase_url ?? "",
    fileInfo: product.file_info,
    isActive: product.is_active,
  });
  const [pending, startTransition] = useTransition();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: k === "isActive" ? e.target.checked : e.target.value }));
  const id = (k: string) => `${k}-${product.id}`;

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await updateProductAction({ productId: product.id, ...v });
          if (res.ok) toast.success(res.message ?? "Enregistré.");
          else toast.error(res.error);
        });
      }}
    >
      <label htmlFor={id("title")} className="space-y-1 text-xs text-muted-foreground sm:col-span-2">
        Titre
        <Input id={id("title")} value={v.title} onChange={set("title")} className="h-10" />
      </label>
      <label htmlFor={id("subtitle")} className="space-y-1 text-xs text-muted-foreground sm:col-span-2">
        Sous-titre
        <Input id={id("subtitle")} value={v.subtitle} onChange={set("subtitle")} className="h-10" />
      </label>
      <label htmlFor={id("price")} className="space-y-1 text-xs text-muted-foreground">
        Prix de vente (FCFA)
        <Input id={id("price")} value={v.priceFcfa} onChange={set("priceFcfa")} inputMode="numeric" className="h-10 tabular-nums" />
      </label>
      <label htmlFor={id("compare")} className="space-y-1 text-xs text-muted-foreground">
        Prix barré (FCFA, facultatif)
        <Input id={id("compare")} value={v.compareAtFcfa} onChange={set("compareAtFcfa")} inputMode="numeric" className="h-10 tabular-nums" />
      </label>
      <label htmlFor={id("url")} className="space-y-1 text-xs text-muted-foreground sm:col-span-2">
        Lien d&apos;achat (boutique externe, https)
        <Input id={id("url")} value={v.purchaseUrl} onChange={set("purchaseUrl")} type="url" placeholder="https://…" className="h-10" />
      </label>
      <label htmlFor={id("file")} className="space-y-1 text-xs text-muted-foreground">
        Format affiché
        <Input id={id("file")} value={v.fileInfo} onChange={set("fileInfo")} className="h-10" />
      </label>
      <div className="flex items-end justify-between gap-3">
        <div className="h-10 content-center">
          <CheckboxField id={id("active")} label="Visible sur le site" checked={v.isActive} onChange={set("isActive")} />
        </div>
        <Button type="submit" variant="outline" className="h-10" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}
