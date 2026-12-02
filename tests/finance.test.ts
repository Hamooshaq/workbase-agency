import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateInvoice,invoiceTransition} from '../lib/finance.ts';
test('calculates integer rupiah with half-up tax rounding',()=>{
 const result=calculateInvoice([{description:'Design',quantity:3,unit_price:100005}],1100);
 assert.equal(result.subtotal,300015);assert.equal(result.tax,33002);assert.equal(result.total,333017);
});
test('rejects fractional quantities, negative prices and overflowing totals',()=>{
 for(const line of [{quantity:1.5,unit_price:5},{quantity:1,unit_price:-1},{quantity:10000,unit_price:2000000000}]) assert.throws(()=>calculateInvoice([{description:'Invalid',...line}],0));
 assert.throws(()=>calculateInvoice([],0));
});
test('paid and void invoices cannot be reopened; draft cannot be paid directly',()=>{
 assert.throws(()=>invoiceTransition('paid','draft')); assert.throws(()=>invoiceTransition('void','sent')); assert.throws(()=>invoiceTransition('draft','paid'));
 assert.doesNotThrow(()=>invoiceTransition('draft','sent'));assert.doesNotThrow(()=>invoiceTransition('sent','paid'));
});
