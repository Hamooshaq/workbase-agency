export interface Member {id:string;name:string;email:string;role:'owner'|'manager'|'member';title:string}
export interface Client {id:string;name:string;contact_name:string;email:string;industry:string;notes:string;status:string}
export interface Project {id:string;client_id:string;name:string;description:string;budget?:number;due_date:string;status:string}
export interface Task {id:string;project_id:string;assignee_id:string;title:string;description:string;due_date:string;priority:string;status:string}
export interface Milestone {id:string;project_id:string;name:string;due_date:string;completed:boolean}
export interface Invoice {id:string;project_id:string;number:string;due_date:string;status:string;subtotal:number;tax:number;total:number;tax_basis_points:number;created_at:string}
export interface Workspace {identity:Member&{workspace_id:string};clients:Client[];projects:Project[];tasks:Task[];members:Member[];milestones:Milestone[];project_members:{project_id:string;member_id:string}[];invoices?:Invoice[];invoice_items?:{id:string;invoice_id:string;description:string;quantity:number;unit_price:number}[];activity:{id:string;actor:string;message:string;created_at:string}[]}
