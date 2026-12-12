/** Public product capabilities. These flags are enforced by server routes, not client settings. */
export const productPolicy = Object.freeze({
 release:29,
 model:'bank-funded-remittance-with-optional-broker-investment',
 memberNumberPurpose:'identity-only',
 walletEnabled:false,
 internalTransfersEnabled:false,
 standaloneTradingEnabled:false,
 rewardCashConversionEnabled:false,
 liveRemittanceEnabled:false,
 liveBrokerageEnabled:false,
 brokerageCandidate:'Alpaca',
 coinRewardsEnabled:false,
 sandboxBrokerOrdersEnabled:true,
});
export const WALLET_DISABLED='G4Money member numbers are identifiers only. Deposits, stored balances, internal transfers and standalone stock trading are unavailable.';
export function assertWorkspaceActionAllowed(action:unknown){
 const type=(action as {type?:unknown}|null)?.type;
 if(['demoTopUp','topUp','buy','sell','redeem','cashInvest','internalTransfer','referral'].includes(String(type)))throw Error(WALLET_DISABLED);
}
