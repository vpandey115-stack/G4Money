import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyBoard,dropDisc,friendPair} from '../lib/connect-four.ts';
test('discs obey gravity without mutating the source board',()=>{const b=emptyBoard(),r=dropDisc(b,3,1);assert.equal(b[38],0);assert.equal(r.board[38],1);assert.equal(dropDisc(r.board,3,2).board[31],2);});
test('full and invalid columns cannot accept another move',()=>{let b=emptyBoard();for(let n=0;n<6;n++)b=dropDisc(b,0,1+n%2).board;assert.throws(()=>dropDisc(b,0,1),/full/);for(const c of [-1,7,1.5])assert.throws(()=>dropDisc(emptyBoard(),c,1));assert.throws(()=>dropDisc([],0,1));});
test('horizontal and vertical wins are detected',()=>{let b=emptyBoard();for(let c=0;c<3;c++)b=dropDisc(b,c,1).board;assert.equal(dropDisc(b,3,1).winner,1);b=emptyBoard();for(let n=0;n<3;n++)b=dropDisc(b,2,2).board;assert.equal(dropDisc(b,2,2).winner,2);});
test('both diagonal directions are detected and edges never wrap',()=>{let b=emptyBoard();b[35]=1;b[29]=1;b[23]=1;b[38]=2;b[31]=2;b[24]=2;assert.equal(dropDisc(b,3,1).winner,1);b=emptyBoard();b[41]=2;b[33]=2;b[25]=2;b[38]=1;b[31]=1;b[24]=1;assert.equal(dropDisc(b,3,2).winner,2);b=emptyBoard();b[34]=1;b[35]=1;b[36]=1;assert.equal(dropDisc(b,2,1).winner,0);});
test('a full board with no winning line ends as a draw',()=>{const b=Array.from({length:42},(_,i)=>(Math.floor(i/7)%2? [2,2,1,1,2,2,1]:[1,1,2,2,1,1,2])[i%7]);const disc=b[0];b[0]=0;const r=dropDisc(b,0,disc);assert.equal(r.winner,0);assert.equal(r.draw,true);});
test('friend pairs have one stable ordering',()=>{assert.deepEqual(friendPair('b','a'),['a','b']);assert.deepEqual(friendPair('a','b'),['a','b']);});
