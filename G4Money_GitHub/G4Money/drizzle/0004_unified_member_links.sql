DROP INDEX recipient_accounts_email_unique;
CREATE UNIQUE INDEX idx_recipient_accounts_owner_email ON recipient_accounts(owner,email);
