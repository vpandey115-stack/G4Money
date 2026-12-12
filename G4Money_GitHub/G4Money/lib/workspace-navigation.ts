export type WorkspaceRole='member';
export type MenuGroup={label:string;items:{page:string;label:string;adminOnly?:boolean}[]};
const groups:MenuGroup[]=[
 {label:'Home',items:[{page:'Overview',label:'Home'}]},
 {label:'Money',items:[{page:'Send money',label:'Send internationally'},{page:'Incoming transfers',label:'Receive money'},{page:'G4 Money account',label:'Member details'},{page:'Business payouts',label:'Business payouts'},{page:'Bank accounts',label:'Linked banks'}]},
 {label:'Investments',items:[{page:'Investment decisions',label:'My investment choices'},{page:'Investments',label:'Remittance investments'},{page:'Market research',label:'Explore the market'}]},
 {label:'People',items:[{page:'Recipients',label:'My recipients'},{page:'Recipient accounts',label:'Link a recipient by email'},{page:'Recipient view',label:'Test recipient view'}]},
 {label:'Community',items:[{page:'Friends',label:'Friends & invitations'},{page:'Games',label:'Play together'}]},
 {label:'Activity',items:[{page:'Account activity',label:'Archived demo activity'},{page:'Activity',label:'Transfer history & receipts'},{page:'Incoming receipts',label:'Received money & receipts'}]},
 {label:'Pilot',items:[{page:'Payments pilot',label:'International payments pilot',adminOnly:true},{page:'Brokerage pilot',label:'Alpaca sandbox',adminOnly:true},{page:'Transfer Trace',label:'Transfer Trace'},{page:'Launch checklist',label:'Launch evidence',adminOnly:true}]},
 {label:'Settings',items:[{page:'Profile',label:'My profile'},{page:'Account access',label:'Sign-in & switch account'},{page:'Appearance',label:'Appearance'},{page:'Partner readiness',label:'Partner readiness'},{page:'Admin review',label:'Founder review',adminOnly:true}]},
];
export function workspaceMenu(role:WorkspaceRole,isAdmin=false){return groups.map(g=>({...g,items:g.items.filter(i=>(!i.adminOnly||isAdmin))})).filter(g=>g.items.length);}
export const pageSlug=(page:string)=>page.toLowerCase().replace(/[^a-z0-9]+/g,'-');
export function pageFromHash(hash:string,role:WorkspaceRole,isAdmin=false){let value='';try{value=decodeURIComponent(hash.replace(/^#/,''));}catch{return 'Overview';}return workspaceMenu(role,isAdmin).flatMap(g=>g.items).find(i=>pageSlug(i.page)===value)?.page||'Overview';}
export const accountModes:Record<string,'summary'|'activity'>={'G4 Money account':'summary','Account activity':'activity'};
export const workspaceShortcuts=[{page:'Overview',label:'Home'},{page:'Send money',label:'Send'},{page:'Incoming transfers',label:'Receive'},{page:'Investments',label:'Invest'}] as const;
export function searchWorkspaceMenu(query:string,role:WorkspaceRole,isAdmin=false){
 const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 if(!words.length)return [];
 return workspaceMenu(role,isAdmin).flatMap(group=>group.items.map(item=>({...item,group:group.label}))).filter(item=>words.every(word=>(item.group+' '+item.label+' '+item.page).toLowerCase().includes(word)));
}
const descriptions:Record<string,string>={
 Overview:'Your remittances, your people and optional investing — together in one place.',
 'Send money':'Choose a recipient, see the full cost and review an optional investment allocation.',
 'Incoming transfers':'See money sent to you and decide what happens to any investment allocation.',
 'Investment decisions':'Choose whether to invest your received allocation or keep it as cash.',
 'G4 Money account':'View your permanent member number. It identifies your profile and holds no money.',
 'Market research':'Explore stock charts and check the date and source of each price.',
 Recipients:'Save the people you support, their country and their payment details.',
 'Recipient accounts':'Use an email address to connect a saved recipient to their own G4 account.',
 Activity:'Find your international transfers, repeat a transfer or download a receipt.',
 'Account activity':'Review your deposits, internal transfers and stock orders, with PDF receipts.',
 Friends:'Add a friend by email and keep in touch through shared games.',
 Games:'Choose a friend and play Connect Four together.',
 'Bank accounts':'Manage external bank previews. G4Money does not hold a balance.',
 'Transfer Trace':'Rehearse amount review, recipient choice and duplicate-order handling with a test case.',
 'Payments pilot':'Founder tools for rehearsing a payment partner flow with test funds.',
 'Launch checklist':'Record the evidence needed for a future licensed partner pilot.',
 Profile:'Manage your name and review your registered country.',
 Appearance:'Choose a seasonal palette or keep the classic G4Money look.',
 'Account access':'Manage email sign-in and switch to another G4 Money account.',
};
export const workspacePageDescription=(page:string)=>descriptions[page]||'Manage this part of your G4 Money account. Financial actions stay in simulation.';
