import { AppError, integer, record, text } from './validation.ts';
export interface InvoiceLine { description: string; quantity: number; unit_price: number }
/** IDR values are whole rupiah; basis points use integer half-up rounding. */
export function calculateInvoice(input: unknown, taxRate: unknown) {
 if (!Array.isArray(input) || input.length === 0 || input.length > 30) throw new AppError('Add between 1 and 30 invoice items.');
 const items: InvoiceLine[] = input.map(value => {
  const row=record(value);
  return {description:text(row.description,'Item description',200),quantity:integer(row.quantity,'Quantity',1,10000),unit_price:integer(row.unit_price,'Unit price')};
 });
 const tax_basis_points=integer(taxRate,'Tax rate',0,2500);
 const raw=items.reduce((sum,item)=>sum+BigInt(item.quantity)*BigInt(item.unit_price),0n);
 const taxValue=(raw*BigInt(tax_basis_points)+5000n)/10000n;
 if (raw+taxValue>2_000_000_000n) throw new AppError('Invoice total exceeds Rp2,000,000,000.');
 return {items,tax_basis_points,subtotal:Number(raw),tax:Number(taxValue),total:Number(raw+taxValue)};
}
export function invoiceTransition(from: string, to: string) {
 const allowed: Record<string,string[]>={draft:['sent','void'],sent:['paid','void'],paid:[],void:[]};
 if (!allowed[from]?.includes(to)) throw new AppError(`Cannot change a ${from} invoice to ${to}.`,409);
}
