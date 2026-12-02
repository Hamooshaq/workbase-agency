import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'WORKBASE — Agency operations, together',description:'A working agency management demonstration: projects, client relationships, team delivery and invoicing in one private workspace.',robots:{index:true,follow:true}};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
