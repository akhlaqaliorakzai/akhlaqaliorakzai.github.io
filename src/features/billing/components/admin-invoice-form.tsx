import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { adminDirectoryService, type AdminBrandListItem } from "@/services/admin-directory.service";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import type { CreateInvoicePayload } from "@/services/admin-billing.service";
import type { Campaign } from "@/types/campaign-management";
import {
  BLANK_INVOICE_FORM_VALUES,
  invoiceFormSchema,
  parseDollarsToCents,
  type InvoiceFormValues,
} from "../types/invoice-form-schema";

interface AdminInvoiceFormProps {
  isSubmitting: boolean;
  onSubmit: (payload: CreateInvoicePayload) => void;
}

export function AdminInvoiceForm({ isSubmitting, onSubmit }: AdminInvoiceFormProps) {
  const [brands, setBrands] = useState<AdminBrandListItem[] | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    formState: { errors, isSubmitting: isFormSubmitting },
  } = useForm<InvoiceFormValues>({
    resolver: zodResolver(invoiceFormSchema),
    defaultValues: BLANK_INVOICE_FORM_VALUES,
  });

  const { fields, append, remove } = useFieldArray({ control, name: "lineItems" });
  const brandId = watch("brandId");
  const currency = watch("currency");
  const lineItems = watch("lineItems");

  useEffect(() => {
    adminDirectoryService.listBrands().then((res) => setBrands(res.brands));
  }, []);

  useEffect(() => {
    if (!brandId) {
      setCampaigns([]);
      setValue("campaignId", "");
      return;
    }
    adminCampaignsService.list({ brandId, pageSize: 50 }).then((res) => setCampaigns(res.items));
  }, [brandId, setValue]);

  const lineItemTotalCents = lineItems.reduce((sum, li) => sum + (parseDollarsToCents(li.unitPriceDollars) ?? 0) * (Number(li.quantity) || 0), 0);

  // Prevents a double-click/Enter-key race from firing a second submission
  // before React re-renders the submit button as disabled — belt-and-braces
  // alongside the parent page's own `isSubmitting` prop and RHF's own
  // `formState.isSubmitting`.
  const submitLocked = isSubmitting || isFormSubmitting;

  function handleFormSubmit(values: InvoiceFormValues) {
    if (submitLocked) return;
    const usingLineItems = values.lineItems.length > 0;

    onSubmit({
      brandId: values.brandId,
      campaignId: values.campaignId || null,
      currency: values.currency.toUpperCase(),
      totalAmountCents: usingLineItems ? undefined : parseDollarsToCents(values.flatAmountDollars)!,
      description: values.description.trim() || undefined,
      issueDate: values.issueDate || null,
      dueDate: values.dueDate || null,
      lineItems: usingLineItems
        ? values.lineItems.map((li) => ({
            description: li.description,
            quantity: Number(li.quantity),
            unitAmountCents: parseDollarsToCents(li.unitPriceDollars)!,
          }))
        : undefined,
    });
  }

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="invoice-brand">Brand</Label>
        <Select value={watch("brandId")} onValueChange={(v) => setValue("brandId", v, { shouldValidate: true })}>
          <SelectTrigger id="invoice-brand" aria-invalid={!!errors.brandId}>
            <SelectValue placeholder={brands ? "Select a brand" : "Loading brands..."} />
          </SelectTrigger>
          <SelectContent>
            {brands?.map((brand) => (
              <SelectItem key={brand.id} value={brand.id}>
                {brand.companyName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors.brandId && <p className="text-xs text-destructive">{errors.brandId.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="invoice-campaign">Campaign (optional)</Label>
        <Select
          value={watch("campaignId")}
          onValueChange={(v) => setValue("campaignId", v, { shouldValidate: true })}
          disabled={!brandId}
        >
          <SelectTrigger id="invoice-campaign">
            <SelectValue placeholder={brandId ? "No specific campaign" : "Select a brand first"} />
          </SelectTrigger>
          <SelectContent>
            {campaigns.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="invoice-currency">Currency</Label>
          <Input
            id="invoice-currency"
            maxLength={3}
            aria-invalid={!!errors.currency}
            {...register("currency", { onChange: (e) => setValue("currency", e.target.value.toUpperCase()) })}
          />
          {errors.currency && <p className="text-xs text-destructive">{errors.currency.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="invoice-issue-date">Issue date</Label>
          <Input id="invoice-issue-date" type="date" aria-invalid={!!errors.issueDate} {...register("issueDate")} />
          {errors.issueDate && <p className="text-xs text-destructive">{errors.issueDate.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="invoice-due-date">Due date</Label>
          <Input id="invoice-due-date" type="date" aria-invalid={!!errors.dueDate} {...register("dueDate")} />
          {errors.dueDate && <p className="text-xs text-destructive">{errors.dueDate.message}</p>}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="invoice-description">Description / notes (optional)</Label>
        <Textarea id="invoice-description" rows={3} aria-invalid={!!errors.description} {...register("description")} />
        {errors.description && <p className="text-xs text-destructive">{errors.description.message}</p>}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <Label>Line items</Label>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => append({ key: crypto.randomUUID(), description: "", quantity: "1", unitPriceDollars: "" })}
          >
            <Plus className="h-3.5 w-3.5" />
            Add line item
          </Button>
        </div>

        {fields.length === 0 ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invoice-flat-amount">Total amount</Label>
            <Input
              id="invoice-flat-amount"
              type="number"
              min={0}
              step="0.01"
              aria-invalid={!!errors.flatAmountDollars}
              placeholder="0.00"
              {...register("flatAmountDollars")}
            />
            {errors.flatAmountDollars && <p className="text-xs text-destructive">{errors.flatAmountDollars.message}</p>}
            <p className="text-xs text-muted-foreground">Or add line items above for a structured breakdown instead.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {fields.map((field, index) => {
              const itemErrors = errors.lineItems?.[index];
              return (
                <div key={field.id} className="grid grid-cols-[1fr_80px_120px_auto] items-start gap-2 rounded-lg border border-border p-3">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`line-item-${index}-description`} className="text-xs">Description</Label>
                    <Input
                      id={`line-item-${index}-description`}
                      aria-invalid={!!itemErrors?.description}
                      {...register(`lineItems.${index}.description`)}
                    />
                    {itemErrors?.description && <p className="text-xs text-destructive">{itemErrors.description.message}</p>}
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`line-item-${index}-quantity`} className="text-xs">Qty</Label>
                    <Input
                      id={`line-item-${index}-quantity`}
                      type="number"
                      min={1}
                      aria-invalid={!!itemErrors?.quantity}
                      {...register(`lineItems.${index}.quantity`)}
                    />
                    {itemErrors?.quantity && <p className="text-xs text-destructive">{itemErrors.quantity.message}</p>}
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`line-item-${index}-unit-price`} className="text-xs">Unit price</Label>
                    <Input
                      id={`line-item-${index}-unit-price`}
                      type="number"
                      min={0}
                      step="0.01"
                      aria-invalid={!!itemErrors?.unitPriceDollars}
                      {...register(`lineItems.${index}.unitPriceDollars`)}
                    />
                    {itemErrors?.unitPriceDollars && <p className="text-xs text-destructive">{itemErrors.unitPriceDollars.message}</p>}
                  </div>
                  <Button type="button" variant="ghost" size="sm" onClick={() => remove(index)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })}
            <p className="text-sm font-medium">
              Total: {(lineItemTotalCents / 100).toFixed(2)} {currency || ""}
            </p>
          </div>
        )}
      </div>

      <Button type="submit" size="lg" disabled={submitLocked} className="mt-2 w-fit">
        {submitLocked && <Loader2 className="h-4 w-4 animate-spin" />}
        Save draft invoice
      </Button>
    </form>
  );
}
