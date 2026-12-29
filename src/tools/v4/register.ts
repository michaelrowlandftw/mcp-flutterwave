import { server } from '../../server.js';
import { createCustomer, CreateCustomerSchema } from './createCustomer.js';
import { createCharge, CreateChargeSchema } from './createCharge.js';
import { getCharge, GetChargeSchema } from './getCharge.js';
import { createRefund, CreateRefundSchema } from './createRefund.js';
import { getCustomer, GetCustomerSchema } from './getCustomer.js';
import { getRefund, GetRefundSchema } from './getRefund.js';
import { getPaymentMethod, GetPaymentMethodSchema } from './getPaymentMethod.js';
import { listCustomers, ListCustomersSchema } from './listCustomers.js';
import { searchCustomers, SearchCustomersSchema } from './searchCustomers.js';
import { updateCustomer, UpdateCustomerSchema } from './updateCustomer.js';
import { listCharges, ListChargesSchema } from './listCharges.js';
import { updateCharge, UpdateChargeSchema } from './updateCharge.js';
import { listRefunds, ListRefundsSchema } from './listRefunds.js';
import { listPaymentMethods, ListPaymentMethodsSchema } from './listPaymentMethods.js';
import { getFees, GetFeesSchema } from './getFees.js';
import { getBanks, GetBanksSchema } from './getBanks.js';
import { getMobileNetworks, GetMobileNetworksSchema } from './getMobileNetworks.js';
import { getWalletBalance, GetWalletBalanceSchema } from './getWalletBalance.js';
import { listWalletBalances, ListWalletBalancesSchema } from './listWalletBalances.js';
import { getWalletStatement, GetWalletStatementSchema } from './getWalletStatement.js';
import { resolveWalletAccount, ResolveWalletAccountSchema } from './resolveWalletAccount.js';
import { listSettlements, ListSettlementsSchema } from './listSettlements.js';
import { getSettlement, GetSettlementSchema } from './getSettlement.js';
import { listChargebacks, ListChargebacksSchema } from './listChargebacks.js';
import { getChargeback, GetChargebackSchema } from './getChargeback.js';
import { createChargeback, CreateChargebackSchema } from './createChargeback.js';
import { updateChargeback, UpdateChargebackSchema } from './updateChargeback.js';
import { createOrder, CreateOrderSchema } from './createOrder.js';
import { getOrder, GetOrderSchema } from './getOrder.js';
import { createVirtualAccount, CreateVirtualAccountSchema } from './createVirtualAccount.js';
import { getVirtualAccount, GetVirtualAccountSchema } from './getVirtualAccount.js';
import { quoteTransferRate, QuoteTransferRateSchema } from './quoteTransferRate.js';
import { getTransferRate, GetTransferRateSchema } from './getTransferRate.js';
import {
  createOrchestratorTransfer,
  CreateOrchestratorTransferSchema,
} from './createOrchestratorTransfer.js';
import { resendWebhook, ResendWebhookSchema } from './resendWebhook.js';
import { getBankBranches, GetBankBranchesSchema } from './getBankBranches.js';
import { resolveBankAccount, ResolveBankAccountSchema } from './resolveBankAccount.js';
import { listOrders, ListOrdersSchema } from './listOrders.js';
import { updateOrder, UpdateOrderSchema } from './updateOrder.js';
import { listVirtualAccounts, ListVirtualAccountsSchema } from './listVirtualAccounts.js';
import { updateVirtualAccount, UpdateVirtualAccountSchema } from './updateVirtualAccount.js';
import { listTransferRecipients, ListTransferRecipientsSchema } from './listTransferRecipients.js';
import {
  createTransferRecipient,
  CreateTransferRecipientSchema,
} from './createTransferRecipient.js';
import { getTransferRecipient, GetTransferRecipientSchema } from './getTransferRecipient.js';
import {
  deleteTransferRecipient,
  DeleteTransferRecipientSchema,
} from './deleteTransferRecipient.js';
import { listTransferSenders, ListTransferSendersSchema } from './listTransferSenders.js';
import { createTransferSender, CreateTransferSenderSchema } from './createTransferSender.js';
import { getTransferSender, GetTransferSenderSchema } from './getTransferSender.js';
import { deleteTransferSender, DeleteTransferSenderSchema } from './deleteTransferSender.js';
import { createTransfer, CreateTransferSchema } from './createTransfer.js';
import { getTransfer, GetTransferSchema } from './getTransfer.js';
import { listTransfers, ListTransfersSchema } from './listTransfers.js';
import { updateTransfer, UpdateTransferSchema } from './updateTransfer.js';
import { retryTransfer, RetryTransferSchema } from './retryTransfer.js';

function createErrorResponse(message: string) {
  return {
    isError: true as const,
    content: [{ type: 'text' as const, text: message }],
  };
}

/** Every v4 tool's handler: run the call, and turn whatever it throws into an MCP error naming what was being done. */
const handler =
  <A, R>(run: (args: A) => Promise<R>, doing: string) =>
  async (args: A) => {
    try {
      return await run(args);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return createErrorResponse(`Error ${doing}: ${message}`);
    }
  };

export const handleCreateCustomer = handler(createCustomer, 'creating customer');
export const handleCreateCharge = handler(createCharge, 'creating charge');
export const handleGetCharge = handler(getCharge, 'retrieving charge');
export const handleCreateRefund = handler(createRefund, 'creating refund');
export const handleGetCustomer = handler(getCustomer, 'retrieving customer');
export const handleGetRefund = handler(getRefund, 'retrieving refund');
export const handleListCustomers = handler(listCustomers, 'listing customers');
export const handleSearchCustomers = handler(searchCustomers, 'searching customers');
export const handleUpdateCustomer = handler(updateCustomer, 'updating customer');
export const handleListCharges = handler(listCharges, 'listing charges');
export const handleUpdateCharge = handler(updateCharge, 'updating charge');
export const handleListRefunds = handler(listRefunds, 'listing refunds');
export const handleListPaymentMethods = handler(listPaymentMethods, 'listing payment methods');
export const handleGetFees = handler(getFees, 'retrieving fees');
export const handleGetBanks = handler(getBanks, 'retrieving banks');
export const handleGetMobileNetworks = handler(getMobileNetworks, 'retrieving mobile networks');
export const handleGetWalletBalance = handler(getWalletBalance, 'retrieving wallet balance');
export const handleListWalletBalances = handler(listWalletBalances, 'listing wallet balances');
export const handleGetWalletStatement = handler(getWalletStatement, 'retrieving wallet statement');
export const handleResolveWalletAccount = handler(resolveWalletAccount, 'resolving wallet account');
export const handleListSettlements = handler(listSettlements, 'listing settlements');
export const handleGetSettlement = handler(getSettlement, 'retrieving settlement');
export const handleListChargebacks = handler(listChargebacks, 'listing chargebacks');
export const handleGetChargeback = handler(getChargeback, 'retrieving chargeback');
export const handleCreateChargeback = handler(createChargeback, 'creating chargeback');
export const handleUpdateChargeback = handler(updateChargeback, 'updating chargeback');
export const handleCreateOrder = handler(createOrder, 'creating order');
export const handleGetOrder = handler(getOrder, 'retrieving order');
export const handleCreateVirtualAccount = handler(createVirtualAccount, 'creating virtual account');
export const handleGetVirtualAccount = handler(getVirtualAccount, 'retrieving virtual account');
export const handleQuoteTransferRate = handler(quoteTransferRate, 'quoting transfer rate');
export const handleGetTransferRate = handler(getTransferRate, 'retrieving transfer rate');
export const handleCreateOrchestratorTransfer = handler(createOrchestratorTransfer, 'creating orchestrator transfer');
export const handleResendWebhook = handler(resendWebhook, 'resending webhook');
export const handleGetBankBranches = handler(getBankBranches, 'retrieving bank branches');
export const handleResolveBankAccount = handler(resolveBankAccount, 'resolving bank account');
export const handleListOrders = handler(listOrders, 'listing orders');
export const handleUpdateOrder = handler(updateOrder, 'updating order');
export const handleListVirtualAccounts = handler(listVirtualAccounts, 'listing virtual accounts');
export const handleUpdateVirtualAccount = handler(updateVirtualAccount, 'updating virtual account');
export const handleListTransferRecipients = handler(listTransferRecipients, 'listing transfer recipients');
export const handleCreateTransferRecipient = handler(createTransferRecipient, 'creating transfer recipient');
export const handleGetTransferRecipient = handler(getTransferRecipient, 'retrieving transfer recipient');
export const handleDeleteTransferRecipient = handler(deleteTransferRecipient, 'deleting transfer recipient');
export const handleListTransferSenders = handler(listTransferSenders, 'listing transfer senders');
export const handleCreateTransferSender = handler(createTransferSender, 'creating transfer sender');
export const handleGetTransferSender = handler(getTransferSender, 'retrieving transfer sender');
export const handleDeleteTransferSender = handler(deleteTransferSender, 'deleting transfer sender');
export const handleCreateTransfer = handler(createTransfer, 'creating transfer');
export const handleGetTransfer = handler(getTransfer, 'retrieving transfer');
export const handleListTransfers = handler(listTransfers, 'listing transfers');
export const handleUpdateTransfer = handler(updateTransfer, 'updating transfer');
export const handleRetryTransfer = handler(retryTransfer, 'retrying transfer');
export const handleGetPaymentMethod = handler(getPaymentMethod, 'retrieving payment method');

export function registerV4PaymentMethodTools() {
  registerV4Tools();
}

export function registerV4Tools() {
  server.tool(
    'create_customer',
    [
      'Create a Flutterwave v4 customer (POST /customers).',
      'Email is required. Optional name, phone, and address improve later charge flows.',
      'Use the returned customer id with create_charge, together with a payment method saved from a hosted checkout or order.',
      'Available in v4 mode (the default).',
    ].join(' '),
    CreateCustomerSchema,
    async (args) => handleCreateCustomer(args),
  );

  server.tool(
    'create_charge',
    [
      'Create a Flutterwave v4 charge (POST /charges).',
      'Requires customer_id from create_customer and payment_method_id of a card saved from a 3DS hosted checkout or order (see list_payment_methods). Card numbers cannot be entered through this server. By default the charge runs 3DS, so the customer must be present: follow the redirect in the result.',
      'Also pass amount, currency, and a unique reference. Available in v4 mode (the default).',
    ].join(' '),
    CreateChargeSchema,
    async (args) => handleCreateCharge(args),
  );

  server.tool(
    'get_charge',
    [
      'Retrieve a Flutterwave v4 charge by id (GET /charges/{id}).',
      'Use after create_charge to poll status. Available in v4 mode (the default).',
    ].join(' '),
    GetChargeSchema,
    async (args) => handleGetCharge(args),
  );

  server.tool(
    'create_refund',
    [
      'Sandbox: refund and settlement statuses and data can differ from live. Check status with verify_payment or the get tool, and treat unknown statuses as pending.',
      'Create a Flutterwave v4 refund (POST /refunds).',
      'Requires charge_id from create_charge, amount, and reason',
      '(duplicate | fraudulent | requested_by_customer | expired_uncaptured_charge).',
      'Available in v4 mode (the default).',
    ].join(' '),
    CreateRefundSchema,
    async (args) => handleCreateRefund(args),
  );

  server.tool(
    'get_customer',
    [
      'Retrieve a Flutterwave v4 customer by id (GET /customers/{id}).',
      'Use after create_customer. Available in v4 mode (the default).',
    ].join(' '),
    GetCustomerSchema,
    async (args) => handleGetCustomer(args),
  );

  server.tool(
    'get_refund',
    [
      'Sandbox: refund and settlement statuses and data can differ from live. Check status with verify_payment or the get tool, and treat unknown statuses as pending.',
      'Retrieve a Flutterwave v4 refund by id (GET /refunds/{id}).',
      'Use after create_refund to poll status. Available in v4 mode (the default).',
    ].join(' '),
    GetRefundSchema,
    async (args) => handleGetRefund(args),
  );

  server.tool(
    'get_payment_method',
    [
      'Retrieve a Flutterwave v4 payment method by id (GET /payment-methods/{id}).',
      'Payment methods come from cards saved on a hosted checkout or order; this server does not create card payment methods. Available in v4 mode (the default).',
    ].join(' '),
    GetPaymentMethodSchema,
    async (args) => handleGetPaymentMethod(args),
  );

  server.tool(
    'list_customers',
    [
      'List Flutterwave v4 customers (GET /customers).',
      'Page size must be 10 to 50. Available in v4 mode (the default).',
    ].join(' '),
    ListCustomersSchema,
    async (args) => handleListCustomers(args),
  );

  server.tool(
    'search_customers',
    [
      'Search Flutterwave v4 customers by email (POST /customers/search).',
      'Available in v4 mode (the default).',
    ].join(' '),
    SearchCustomersSchema,
    async (args) => handleSearchCustomers(args),
  );

  server.tool(
    'update_customer',
    [
      'Update a Flutterwave v4 customer (PUT /customers/{id}).',
      'Pass at least one of name, phone, address, or meta.',
      'Available in v4 mode (the default).',
    ].join(' '),
    UpdateCustomerSchema,
    async (args) => handleUpdateCustomer(args),
  );

  server.tool(
    'list_charges',
    [
      'List Flutterwave v4 charges (GET /charges).',
      'Optional filters: status, reference, customer_id, payment_method_id, from, to.',
      'from and to are ISO 8601 date-times (time of day is used); to must be at least one minute before now. Pages with page and size.',
      'Available in v4 mode (the default).',
    ].join(' '),
    ListChargesSchema,
    async (args) => handleListCharges(args),
  );

  server.tool(
    'update_charge',
    [
      'Update a Flutterwave v4 charge (PUT /charges/{id}).',
      'Pass meta and/or an authorization object (otp, external_3ds, or avs). PIN authorization is not available through this server: card PINs must not pass through the AI model.',
      'Available in v4 mode (the default).',
    ].join(' '),
    UpdateChargeSchema,
    async (args) => handleUpdateCharge(args),
  );

  server.tool(
    'list_refunds',
    [
      'Sandbox: refund and settlement statuses and data can differ from live. Check status with verify_payment or the get tool, and treat unknown statuses as pending.',
      'List Flutterwave v4 refunds (GET /refunds).',
      'Optional from/to range: ISO 8601 date-times, but only the date is used. Pages with page and size.',
      'Available in v4 mode (the default).',
    ].join(' '),
    ListRefundsSchema,
    async (args) => handleListRefunds(args),
  );

  server.tool(
    'list_payment_methods',
    [
      'List Flutterwave v4 payment methods (GET /payment-methods).',
      'Page size must be 10 to 50. Available in v4 mode (the default).',
    ].join(' '),
    ListPaymentMethodsSchema,
    async (args) => handleListPaymentMethods(args),
  );

  server.tool(
    'get_fees',
    [
      'Retrieve Flutterwave v4 transaction fees (GET /fees).',
      'Requires amount, currency, and payment_method. Optional card6, country, and network.',
      'Available in v4 mode (the default).',
    ].join(' '),
    GetFeesSchema,
    async (args) => handleGetFees(args),
  );

  server.tool(
    'get_banks',
    [
      'List Flutterwave v4 banks for a country (GET /banks?country=).',
      'Country is an ISO2 code such as NG. Available in v4 mode (the default).',
    ].join(' '),
    GetBanksSchema,
    async (args) => handleGetBanks(args),
  );

  server.tool(
    'get_mobile_networks',
    [
      'List Flutterwave v4 mobile networks for a country (GET /mobile-networks?country=).',
      'Country is an ISO2 code such as GH. Available in v4 mode (the default).',
    ].join(' '),
    GetMobileNetworksSchema,
    async (args) => handleGetMobileNetworks(args),
  );

  server.tool(
    'get_wallet_balance',
    [
      'Fetch the Flutterwave v4 wallet balance for one currency (GET /wallets/balances/{currency}).',
      'Available in v4 mode (the default).',
    ].join(' '),
    GetWalletBalanceSchema,
    async (args) => handleGetWalletBalance(args),
  );

  server.tool(
    'list_wallet_balances',
    [
      'Fetch Flutterwave v4 wallet balances for every currency (GET /wallets/balances).',
      'Available in v4 mode (the default).',
    ].join(' '),
    ListWalletBalancesSchema,
    async () => handleListWalletBalances({}),
  );

  server.tool(
    'get_wallet_statement',
    [
      'Retrieve a Flutterwave v4 wallet statement (GET /wallets/statement).',
      'Currency is required. Optional from, to, size, and cursors.',
      'from and to are date only (yyyy-MM-dd); ISO date-times are rejected. Pages with next and previous cursors.',
      'No entries comes back as an empty data list.',
      'Available in v4 mode (the default).',
    ].join(' '),
    GetWalletStatementSchema,
    async (args) => handleGetWalletStatement(args),
  );

  server.tool(
    'resolve_wallet_account',
    [
      'Resolve a Flutterwave v4 wallet account (POST /wallets/account-resolve).',
      'Provider is currently flutterwave. Pass the provider identifier.',
      'Available in v4 mode (the default).',
    ].join(' '),
    ResolveWalletAccountSchema,
    async (args) => handleResolveWalletAccount(args),
  );

  server.tool(
    'list_settlements',
    [
      'Sandbox: refund and settlement statuses and data can differ from live. Check status with verify_payment or the get tool, and treat unknown statuses as pending.',
      'List Flutterwave v4 settlements (GET /settlements).',
      'Optional from/to range: ISO 8601 date-times on transaction_datetime, but only the date is used. Pages with page and size (10 to 50).',
      'Available in v4 mode (the default).',
    ].join(' '),
    ListSettlementsSchema,
    async (args) => handleListSettlements(args),
  );

  server.tool(
    'get_settlement',
    [
      'Sandbox: refund and settlement statuses and data can differ from live. Check status with verify_payment or the get tool, and treat unknown statuses as pending.',
      'Retrieve a Flutterwave v4 settlement by id (GET /settlements/{id}).',
      'Optional page and size select settlement lines.',
      'Available in v4 mode (the default).',
    ].join(' '),
    GetSettlementSchema,
    async (args) => handleGetSettlement(args),
  );

  server.tool(
    'list_chargebacks',
    [
      'List Flutterwave v4 chargebacks (GET /chargebacks).',
      'Optional from/to range: ISO 8601 date-times, but only the date is used. Pages with page and size.',
      'Available in v4 mode (the default).',
    ].join(' '),
    ListChargebacksSchema,
    async (args) => handleListChargebacks(args),
  );

  server.tool(
    'get_chargeback',
    [
      'Retrieve a Flutterwave v4 chargeback by id (GET /chargebacks/{id}).',
      'Available in v4 mode (the default).',
    ].join(' '),
    GetChargebackSchema,
    async (args) => handleGetChargeback(args),
  );

  server.tool(
    'create_chargeback',
    [
      'Create a Flutterwave v4 chargeback (POST /chargebacks).',
      'Requires charge_id, amount, type (local | international), and expiry in hours.',
      'Available in v4 mode (the default).',
    ].join(' '),
    CreateChargebackSchema,
    async (args) => handleCreateChargeback(args),
  );

  server.tool(
    'update_chargeback',
    [
      'Update a Flutterwave v4 chargeback (PUT /chargebacks/{id}).',
      'Status is accepted, declined, or partially-accepted.',
      'Available in v4 mode (the default).',
    ].join(' '),
    UpdateChargebackSchema,
    async (args) => handleUpdateChargeback(args),
  );

  server.tool(
    'create_order',
    [
      'Create a Flutterwave v4 order (POST /orders).',
      'Requires amount, currency, reference, customer_id, and payment_method_id.',
      'Available in v4 mode (the default).',
    ].join(' '),
    CreateOrderSchema,
    async (args) => handleCreateOrder(args),
  );

  server.tool(
    'get_order',
    [
      'Retrieve a Flutterwave v4 order by id (GET /orders/{id}).',
      'Available in v4 mode (the default).',
    ].join(' '),
    GetOrderSchema,
    async (args) => handleGetOrder(args),
  );

  server.tool(
    'create_virtual_account',
    [
      'Create a Flutterwave v4 virtual account (POST /virtual-accounts).',
      'Requires customer_id, reference, currency (NGN, GHS, EGP, KES, MAD, or ZAR), and account_type (static or dynamic).',
      'Available in v4 mode (the default).',
    ].join(' '),
    CreateVirtualAccountSchema,
    async (args) => handleCreateVirtualAccount(args),
  );

  server.tool(
    'get_virtual_account',
    [
      'Retrieve a Flutterwave v4 virtual account by id (GET /virtual-accounts/{id}).',
      'Available in v4 mode (the default).',
    ].join(' '),
    GetVirtualAccountSchema,
    async (args) => handleGetVirtualAccount(args),
  );

  server.tool(
    'quote_transfer_rate',
    [
      'Quote a Flutterwave v4 transfer rate (POST /transfers/rates).',
      'Requires source.currency and destination.currency plus destination.amount.',
      'Available in v4 mode (the default).',
    ].join(' '),
    QuoteTransferRateSchema,
    async (args) => handleQuoteTransferRate(args),
  );

  server.tool(
    'get_transfer_rate',
    [
      'Retrieve a Flutterwave v4 transfer rate by id (GET /transfers/rates/{id}).',
      'Available in v4 mode (the default).',
    ].join(' '),
    GetTransferRateSchema,
    async (args) => handleGetTransferRate(args),
  );

  server.tool(
    'create_orchestrator_transfer',
    [
      'Create a Flutterwave v4 transfer with inline recipient details (POST /direct-transfers).',
      'type is bank, mobile_money, wallet, cash_pickup, or crypto. action is instant, deferred, or scheduled.',
      'Available in v4 mode (the default).',
    ].join(' '),
    CreateOrchestratorTransferSchema,
    async (args) => handleCreateOrchestratorTransfer(args),
  );

  server.tool(
    'resend_webhook',
    [
      'Resend a Flutterwave v4 webhook (POST /resend-webhook).',
      'type is charge.completed, transfer.disburse, transfer.reversal, or order.authorization.',
      'Available in v4 mode (the default).',
    ].join(' '),
    ResendWebhookSchema,
    async (args) => handleResendWebhook(args),
  );

  server.tool(
    'get_bank_branches',
    [
      'List Flutterwave v4 branches for a bank (GET /banks/{id}/branches).',
      'The id comes from get_banks.',
      'Available in v4 mode (the default).',
    ].join(' '),
    GetBankBranchesSchema,
    async (args) => handleGetBankBranches(args),
  );

  server.tool(
    'resolve_bank_account',
    [
      'Resolve a Flutterwave v4 bank account (POST /banks/account-resolve).',
      'Currency is NGN, GBP, USD, GHS, or UGX. NGN account requires code and number.',
      'Available in v4 mode (the default).',
    ].join(' '),
    ResolveBankAccountSchema,
    async (args) => handleResolveBankAccount(args),
  );

  server.tool(
    'list_orders',
    [
      'List Flutterwave v4 orders (GET /orders).',
      'Optional filters: status, from, to, customer_id, and payment_method_id.',
      'Available in v4 mode (the default).',
    ].join(' '),
    ListOrdersSchema,
    async (args) => handleListOrders(args),
  );

  server.tool(
    'update_order',
    [
      'Update a Flutterwave v4 order (PUT /orders/{id}).',
      'Provide meta, or action void or capture.',
      'Available in v4 mode (the default).',
    ].join(' '),
    UpdateOrderSchema,
    async (args) => handleUpdateOrder(args),
  );

  server.tool(
    'list_virtual_accounts',
    [
      'List Flutterwave v4 virtual accounts (GET /virtual-accounts).',
      'Optional filters: from, to, and reference.',
      'Available in v4 mode (the default).',
    ].join(' '),
    ListVirtualAccountsSchema,
    async (args) => handleListVirtualAccounts(args),
  );

  server.tool(
    'update_virtual_account',
    [
      'Update a Flutterwave v4 virtual account (PUT /virtual-accounts/{id}).',
      'action_type is update_bvn or update_status. update_status sets status to inactive.',
      'Available in v4 mode (the default).',
    ].join(' '),
    UpdateVirtualAccountSchema,
    async (args) => handleUpdateVirtualAccount(args),
  );

  server.tool(
    'list_transfer_recipients',
    [
      'List Flutterwave v4 transfer recipients (GET /transfers/recipients).',
      'Available in v4 mode (the default).',
    ].join(' '),
    ListTransferRecipientsSchema,
    async (args) => handleListTransferRecipients(args),
  );

  server.tool(
    'create_transfer_recipient',
    [
      'Create a Flutterwave v4 transfer recipient (POST /transfers/recipients).',
      'type selects the rail, for example bank_ngn. NGN bank recipients require bank.account_number and bank.code.',
      'Available in v4 mode (the default).',
    ].join(' '),
    CreateTransferRecipientSchema,
    async (args) => handleCreateTransferRecipient(args),
  );

  server.tool(
    'get_transfer_recipient',
    [
      'Retrieve a Flutterwave v4 transfer recipient (GET /transfers/recipients/{id}).',
      'Available in v4 mode (the default).',
    ].join(' '),
    GetTransferRecipientSchema,
    async (args) => handleGetTransferRecipient(args),
  );

  server.tool(
    'delete_transfer_recipient',
    [
      'Delete a Flutterwave v4 transfer recipient (DELETE /transfers/recipients/{id}).',
      'Available in v4 mode (the default).',
    ].join(' '),
    DeleteTransferRecipientSchema,
    async (args) => handleDeleteTransferRecipient(args),
  );

  server.tool(
    'list_transfer_senders',
    [
      'List Flutterwave v4 transfer senders (GET /transfers/senders).',
      'Available in v4 mode (the default).',
    ].join(' '),
    ListTransferSendersSchema,
    async (args) => handleListTransferSenders(args),
  );

  server.tool(
    'create_transfer_sender',
    [
      'Create a Flutterwave v4 transfer sender (POST /transfers/senders).',
      'type is generic_sender, bank_egp, bank_gbp, bank_eur, or mobile_money_egp. Every sender requires a first and last name.',
      'Available in v4 mode (the default).',
    ].join(' '),
    CreateTransferSenderSchema,
    async (args) => handleCreateTransferSender(args),
  );

  server.tool(
    'get_transfer_sender',
    [
      'Retrieve a Flutterwave v4 transfer sender (GET /transfers/senders/{id}).',
      'Available in v4 mode (the default).',
    ].join(' '),
    GetTransferSenderSchema,
    async (args) => handleGetTransferSender(args),
  );

  server.tool(
    'delete_transfer_sender',
    [
      'Delete a Flutterwave v4 transfer sender (DELETE /transfers/senders/{id}).',
      'Available in v4 mode (the default).',
    ].join(' '),
    DeleteTransferSenderSchema,
    async (args) => handleDeleteTransferSender(args),
  );

  server.tool(
    'create_transfer',
    [
      'Create a Flutterwave v4 transfer (POST /transfers).',
      'Requires action (instant, deferred, or scheduled), recipient_id, source_currency, and amount. sender_id is optional. Scheduled transfers also need disburse_option.',
      'Available in v4 mode (the default).',
    ].join(' '),
    CreateTransferSchema,
    async (args) => handleCreateTransfer(args),
  );

  server.tool(
    'get_transfer',
    [
      'Retrieve a Flutterwave v4 transfer (GET /transfers/{id}).',
      'Available in v4 mode (the default).',
    ].join(' '),
    GetTransferSchema,
    async (args) => handleGetTransfer(args),
  );

  server.tool(
    'list_transfers',
    [
      'List Flutterwave v4 transfers (GET /transfers).',
      'from and to are date only (yyyy-MM-dd); ISO date-times are rejected. Pages with next and previous cursors and size; there is no page number.',
      'Available in v4 mode (the default).',
    ].join(' '),
    ListTransfersSchema,
    async (args) => handleListTransfers(args),
  );

  server.tool(
    'update_transfer',
    [
      'Update a deferred or scheduled Flutterwave v4 transfer (PUT /transfers/{id}).',
      'Provide initiate, close, or disburse_option.',
      'Available in v4 mode (the default).',
    ].join(' '),
    UpdateTransferSchema,
    async (args) => handleUpdateTransfer(args),
  );

  server.tool(
    'retry_transfer',
    [
      'Retry or duplicate a Flutterwave v4 transfer (POST /transfers/{id}/retries).',
      'action is retry or duplicate. An "unknown" answer means the payout may have been sent: do not call this again, look it up first.',
      'Available in v4 mode (the default).',
    ].join(' '),
    RetryTransferSchema,
    async (args) => handleRetryTransfer(args),
  );
}
