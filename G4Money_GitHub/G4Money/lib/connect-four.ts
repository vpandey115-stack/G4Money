export const emptyBoard=()=>Array<number>(42).fill(0);
export function dropDisc(board:number[],column:number,player:number){
 if(board.length!==42||board.some(v=>![0,1,2].includes(v)))throw Error('Invalid board.');
 if(!Number.isInteger(column)||column<0||column>6||![1,2].includes(player))throw Error('Choose a valid column.');
 const next=[...board];let row=5;while(row>=0&&next[row*7+column]!==0)row--;
 if(row<0)throw Error('This column is full.');next[row*7+column]=player;
 let winner=0;
 for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]){let count=1;for(const direction of [-1,1]){let r=row+dr*direction,c=column+dc*direction;while(r>=0&&r<6&&c>=0&&c<7&&next[r*7+c]===player){count++;r+=dr*direction;c+=dc*direction;}}if(count>=4)winner=player;}
 return {board:next,winner,draw:!winner&&next.every(v=>v!==0)};
}
export const friendPair=(a:string,b:string)=>a<b?[a,b]:[b,a];
