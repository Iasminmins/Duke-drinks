-- CPF/CNPJ informado no cadastro do negócio, usado na identificação do cliente da assinatura.
alter table tenants add column if not exists responsavel_documento text;
