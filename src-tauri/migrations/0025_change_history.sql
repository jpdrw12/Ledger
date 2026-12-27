-- Change history: every insert, edit and delete of ledger data is recorded here
-- by triggers, so the History tab can show what changed and put it back
-- (see src/lib/history.js). Triggers rather than db.js code so nothing can
-- write without being recorded, including rows removed by ON DELETE CASCADE.
--
-- `batch` ties together the rows written by one user action. db.js's
-- runAction() names the current action in change_context for its duration; a
-- write outside any action gets a batch of its own. `reverts` is set when the
-- action itself undid something: a batch id, or 'after:<change_log.id>'.
--
-- Rows are stored as JSON with every column except updated_at, and an edit
-- that only touches updated_at (the 0013 triggers) isn't recorded.
--
-- ADDING A COLUMN to one of these tables later? Its three triggers must be
-- dropped and recreated with the new column in the same migration, or changes
-- to it won't be recorded or restored. A test in db.test.js checks this.
CREATE TABLE IF NOT EXISTS change_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  batch TEXT NOT NULL,
  label TEXT,
  reverts TEXT,
  tbl TEXT NOT NULL,
  op TEXT NOT NULL,
  old_row TEXT,
  new_row TEXT
);
CREATE INDEX IF NOT EXISTS idx_change_log_batch ON change_log(batch);

CREATE TABLE IF NOT EXISTS change_context (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  batch TEXT,
  label TEXT,
  reverts TEXT
);
INSERT INTO change_context (id) VALUES (1);

-- The category last chosen for a merchant on the Bank Import tab, so the same
-- merchant is filled in next time. source is 'card' or 'debt'.
CREATE TABLE IF NOT EXISTS merchant_categories (
  source TEXT NOT NULL,
  merchant TEXT NOT NULL,
  category TEXT NOT NULL,
  PRIMARY KEY (source, merchant)
);

-- accounts
CREATE TRIGGER accounts_log_ai AFTER INSERT ON accounts BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'accounts', 'insert',
    NULL,
    json_object('id', NEW.id, 'name', NEW.name, 'starting_balance', NEW.starting_balance, 'exclude_from_total', NEW.exclude_from_total, 'sort_order', NEW.sort_order)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER accounts_log_au AFTER UPDATE ON accounts WHEN NEW.id IS NOT OLD.id OR NEW.name IS NOT OLD.name OR NEW.starting_balance IS NOT OLD.starting_balance OR NEW.exclude_from_total IS NOT OLD.exclude_from_total OR NEW.sort_order IS NOT OLD.sort_order BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'accounts', 'update',
    json_object('id', OLD.id, 'name', OLD.name, 'starting_balance', OLD.starting_balance, 'exclude_from_total', OLD.exclude_from_total, 'sort_order', OLD.sort_order),
    json_object('id', NEW.id, 'name', NEW.name, 'starting_balance', NEW.starting_balance, 'exclude_from_total', NEW.exclude_from_total, 'sort_order', NEW.sort_order)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER accounts_log_ad AFTER DELETE ON accounts BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'accounts', 'delete',
    json_object('id', OLD.id, 'name', OLD.name, 'starting_balance', OLD.starting_balance, 'exclude_from_total', OLD.exclude_from_total, 'sort_order', OLD.sort_order),
    NULL
  FROM change_context WHERE id = 1;
END;

-- bills
CREATE TRIGGER bills_log_ai AFTER INSERT ON bills BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'bills', 'insert',
    NULL,
    json_object('id', NEW.id, 'name', NEW.name, 'category', NEW.category, 'default_amount', NEW.default_amount, 'default_slot', NEW.default_slot, 'due_day', NEW.due_day, 'payment_type', NEW.payment_type, 'auto_add', NEW.auto_add, 'add_to_slot1', NEW.add_to_slot1, 'add_to_slot2', NEW.add_to_slot2, 'due_day2', NEW.due_day2)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER bills_log_au AFTER UPDATE ON bills WHEN NEW.id IS NOT OLD.id OR NEW.name IS NOT OLD.name OR NEW.category IS NOT OLD.category OR NEW.default_amount IS NOT OLD.default_amount OR NEW.default_slot IS NOT OLD.default_slot OR NEW.due_day IS NOT OLD.due_day OR NEW.payment_type IS NOT OLD.payment_type OR NEW.auto_add IS NOT OLD.auto_add OR NEW.add_to_slot1 IS NOT OLD.add_to_slot1 OR NEW.add_to_slot2 IS NOT OLD.add_to_slot2 OR NEW.due_day2 IS NOT OLD.due_day2 BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'bills', 'update',
    json_object('id', OLD.id, 'name', OLD.name, 'category', OLD.category, 'default_amount', OLD.default_amount, 'default_slot', OLD.default_slot, 'due_day', OLD.due_day, 'payment_type', OLD.payment_type, 'auto_add', OLD.auto_add, 'add_to_slot1', OLD.add_to_slot1, 'add_to_slot2', OLD.add_to_slot2, 'due_day2', OLD.due_day2),
    json_object('id', NEW.id, 'name', NEW.name, 'category', NEW.category, 'default_amount', NEW.default_amount, 'default_slot', NEW.default_slot, 'due_day', NEW.due_day, 'payment_type', NEW.payment_type, 'auto_add', NEW.auto_add, 'add_to_slot1', NEW.add_to_slot1, 'add_to_slot2', NEW.add_to_slot2, 'due_day2', NEW.due_day2)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER bills_log_ad AFTER DELETE ON bills BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'bills', 'delete',
    json_object('id', OLD.id, 'name', OLD.name, 'category', OLD.category, 'default_amount', OLD.default_amount, 'default_slot', OLD.default_slot, 'due_day', OLD.due_day, 'payment_type', OLD.payment_type, 'auto_add', OLD.auto_add, 'add_to_slot1', OLD.add_to_slot1, 'add_to_slot2', OLD.add_to_slot2, 'due_day2', OLD.due_day2),
    NULL
  FROM change_context WHERE id = 1;
END;

-- goals
CREATE TRIGGER goals_log_ai AFTER INSERT ON goals BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'goals', 'insert',
    NULL,
    json_object('id', NEW.id, 'name', NEW.name, 'target_amount', NEW.target_amount, 'starting_balance', NEW.starting_balance, 'sort_order', NEW.sort_order, 'auto_contribute_amount', NEW.auto_contribute_amount, 'auto_contribute_account_id', NEW.auto_contribute_account_id)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER goals_log_au AFTER UPDATE ON goals WHEN NEW.id IS NOT OLD.id OR NEW.name IS NOT OLD.name OR NEW.target_amount IS NOT OLD.target_amount OR NEW.starting_balance IS NOT OLD.starting_balance OR NEW.sort_order IS NOT OLD.sort_order OR NEW.auto_contribute_amount IS NOT OLD.auto_contribute_amount OR NEW.auto_contribute_account_id IS NOT OLD.auto_contribute_account_id BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'goals', 'update',
    json_object('id', OLD.id, 'name', OLD.name, 'target_amount', OLD.target_amount, 'starting_balance', OLD.starting_balance, 'sort_order', OLD.sort_order, 'auto_contribute_amount', OLD.auto_contribute_amount, 'auto_contribute_account_id', OLD.auto_contribute_account_id),
    json_object('id', NEW.id, 'name', NEW.name, 'target_amount', NEW.target_amount, 'starting_balance', NEW.starting_balance, 'sort_order', NEW.sort_order, 'auto_contribute_amount', NEW.auto_contribute_amount, 'auto_contribute_account_id', NEW.auto_contribute_account_id)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER goals_log_ad AFTER DELETE ON goals BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'goals', 'delete',
    json_object('id', OLD.id, 'name', OLD.name, 'target_amount', OLD.target_amount, 'starting_balance', OLD.starting_balance, 'sort_order', OLD.sort_order, 'auto_contribute_amount', OLD.auto_contribute_amount, 'auto_contribute_account_id', OLD.auto_contribute_account_id),
    NULL
  FROM change_context WHERE id = 1;
END;

-- debts
CREATE TRIGGER debts_log_ai AFTER INSERT ON debts BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debts', 'insert',
    NULL,
    json_object('id', NEW.id, 'name', NEW.name, 'apr', NEW.apr, 'balance', NEW.balance, 'sort_order', NEW.sort_order, 'spendable', NEW.spendable)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER debts_log_au AFTER UPDATE ON debts WHEN NEW.id IS NOT OLD.id OR NEW.name IS NOT OLD.name OR NEW.apr IS NOT OLD.apr OR NEW.balance IS NOT OLD.balance OR NEW.sort_order IS NOT OLD.sort_order OR NEW.spendable IS NOT OLD.spendable BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debts', 'update',
    json_object('id', OLD.id, 'name', OLD.name, 'apr', OLD.apr, 'balance', OLD.balance, 'sort_order', OLD.sort_order, 'spendable', OLD.spendable),
    json_object('id', NEW.id, 'name', NEW.name, 'apr', NEW.apr, 'balance', NEW.balance, 'sort_order', NEW.sort_order, 'spendable', NEW.spendable)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER debts_log_ad AFTER DELETE ON debts BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debts', 'delete',
    json_object('id', OLD.id, 'name', OLD.name, 'apr', OLD.apr, 'balance', OLD.balance, 'sort_order', OLD.sort_order, 'spendable', OLD.spendable),
    NULL
  FROM change_context WHERE id = 1;
END;

-- months
CREATE TRIGGER months_log_ai AFTER INSERT ON months BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'months', 'insert',
    NULL,
    json_object('id', NEW.id, 'month_label', NEW.month_label, 'sequence', NEW.sequence)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER months_log_au AFTER UPDATE ON months WHEN NEW.id IS NOT OLD.id OR NEW.month_label IS NOT OLD.month_label OR NEW.sequence IS NOT OLD.sequence BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'months', 'update',
    json_object('id', OLD.id, 'month_label', OLD.month_label, 'sequence', OLD.sequence),
    json_object('id', NEW.id, 'month_label', NEW.month_label, 'sequence', NEW.sequence)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER months_log_ad AFTER DELETE ON months BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'months', 'delete',
    json_object('id', OLD.id, 'month_label', OLD.month_label, 'sequence', OLD.sequence),
    NULL
  FROM change_context WHERE id = 1;
END;

-- pay_blocks
CREATE TRIGGER pay_blocks_log_ai AFTER INSERT ON pay_blocks BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'pay_blocks', 'insert',
    NULL,
    json_object('id', NEW.id, 'month_id', NEW.month_id, 'slot', NEW.slot, 'income', NEW.income, 'income_account_id', NEW.income_account_id)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER pay_blocks_log_au AFTER UPDATE ON pay_blocks WHEN NEW.id IS NOT OLD.id OR NEW.month_id IS NOT OLD.month_id OR NEW.slot IS NOT OLD.slot OR NEW.income IS NOT OLD.income OR NEW.income_account_id IS NOT OLD.income_account_id BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'pay_blocks', 'update',
    json_object('id', OLD.id, 'month_id', OLD.month_id, 'slot', OLD.slot, 'income', OLD.income, 'income_account_id', OLD.income_account_id),
    json_object('id', NEW.id, 'month_id', NEW.month_id, 'slot', NEW.slot, 'income', NEW.income, 'income_account_id', NEW.income_account_id)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER pay_blocks_log_ad AFTER DELETE ON pay_blocks BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'pay_blocks', 'delete',
    json_object('id', OLD.id, 'month_id', OLD.month_id, 'slot', OLD.slot, 'income', OLD.income, 'income_account_id', OLD.income_account_id),
    NULL
  FROM change_context WHERE id = 1;
END;

-- additions
CREATE TRIGGER additions_log_ai AFTER INSERT ON additions BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'additions', 'insert',
    NULL,
    json_object('id', NEW.id, 'pay_block_id', NEW.pay_block_id, 'name', NEW.name, 'amount', NEW.amount, 'account_id', NEW.account_id)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER additions_log_au AFTER UPDATE ON additions WHEN NEW.id IS NOT OLD.id OR NEW.pay_block_id IS NOT OLD.pay_block_id OR NEW.name IS NOT OLD.name OR NEW.amount IS NOT OLD.amount OR NEW.account_id IS NOT OLD.account_id BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'additions', 'update',
    json_object('id', OLD.id, 'pay_block_id', OLD.pay_block_id, 'name', OLD.name, 'amount', OLD.amount, 'account_id', OLD.account_id),
    json_object('id', NEW.id, 'pay_block_id', NEW.pay_block_id, 'name', NEW.name, 'amount', NEW.amount, 'account_id', NEW.account_id)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER additions_log_ad AFTER DELETE ON additions BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'additions', 'delete',
    json_object('id', OLD.id, 'pay_block_id', OLD.pay_block_id, 'name', OLD.name, 'amount', OLD.amount, 'account_id', OLD.account_id),
    NULL
  FROM change_context WHERE id = 1;
END;

-- bill_payments
CREATE TRIGGER bill_payments_log_ai AFTER INSERT ON bill_payments BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'bill_payments', 'insert',
    NULL,
    json_object('id', NEW.id, 'month_id', NEW.month_id, 'bill_id', NEW.bill_id, 'amount_paid', NEW.amount_paid, 'paid', NEW.paid, 'account_id', NEW.account_id, 'due_date', NEW.due_date, 'slot', NEW.slot)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER bill_payments_log_au AFTER UPDATE ON bill_payments WHEN NEW.id IS NOT OLD.id OR NEW.month_id IS NOT OLD.month_id OR NEW.bill_id IS NOT OLD.bill_id OR NEW.amount_paid IS NOT OLD.amount_paid OR NEW.paid IS NOT OLD.paid OR NEW.account_id IS NOT OLD.account_id OR NEW.due_date IS NOT OLD.due_date OR NEW.slot IS NOT OLD.slot BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'bill_payments', 'update',
    json_object('id', OLD.id, 'month_id', OLD.month_id, 'bill_id', OLD.bill_id, 'amount_paid', OLD.amount_paid, 'paid', OLD.paid, 'account_id', OLD.account_id, 'due_date', OLD.due_date, 'slot', OLD.slot),
    json_object('id', NEW.id, 'month_id', NEW.month_id, 'bill_id', NEW.bill_id, 'amount_paid', NEW.amount_paid, 'paid', NEW.paid, 'account_id', NEW.account_id, 'due_date', NEW.due_date, 'slot', NEW.slot)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER bill_payments_log_ad AFTER DELETE ON bill_payments BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'bill_payments', 'delete',
    json_object('id', OLD.id, 'month_id', OLD.month_id, 'bill_id', OLD.bill_id, 'amount_paid', OLD.amount_paid, 'paid', OLD.paid, 'account_id', OLD.account_id, 'due_date', OLD.due_date, 'slot', OLD.slot),
    NULL
  FROM change_context WHERE id = 1;
END;

-- expenses
CREATE TRIGGER expenses_log_ai AFTER INSERT ON expenses BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'expenses', 'insert',
    NULL,
    json_object('id', NEW.id, 'month_id', NEW.month_id, 'slot', NEW.slot, 'category', NEW.category, 'amount', NEW.amount, 'tag', NEW.tag, 'account_id', NEW.account_id, 'date', NEW.date)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER expenses_log_au AFTER UPDATE ON expenses WHEN NEW.id IS NOT OLD.id OR NEW.month_id IS NOT OLD.month_id OR NEW.slot IS NOT OLD.slot OR NEW.category IS NOT OLD.category OR NEW.amount IS NOT OLD.amount OR NEW.tag IS NOT OLD.tag OR NEW.account_id IS NOT OLD.account_id OR NEW.date IS NOT OLD.date BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'expenses', 'update',
    json_object('id', OLD.id, 'month_id', OLD.month_id, 'slot', OLD.slot, 'category', OLD.category, 'amount', OLD.amount, 'tag', OLD.tag, 'account_id', OLD.account_id, 'date', OLD.date),
    json_object('id', NEW.id, 'month_id', NEW.month_id, 'slot', NEW.slot, 'category', NEW.category, 'amount', NEW.amount, 'tag', NEW.tag, 'account_id', NEW.account_id, 'date', NEW.date)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER expenses_log_ad AFTER DELETE ON expenses BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'expenses', 'delete',
    json_object('id', OLD.id, 'month_id', OLD.month_id, 'slot', OLD.slot, 'category', OLD.category, 'amount', OLD.amount, 'tag', OLD.tag, 'account_id', OLD.account_id, 'date', OLD.date),
    NULL
  FROM change_context WHERE id = 1;
END;

-- goal_contributions
CREATE TRIGGER goal_contributions_log_ai AFTER INSERT ON goal_contributions BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'goal_contributions', 'insert',
    NULL,
    json_object('id', NEW.id, 'month_id', NEW.month_id, 'goal_id', NEW.goal_id, 'amount', NEW.amount, 'account_id', NEW.account_id, 'kind', NEW.kind)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER goal_contributions_log_au AFTER UPDATE ON goal_contributions WHEN NEW.id IS NOT OLD.id OR NEW.month_id IS NOT OLD.month_id OR NEW.goal_id IS NOT OLD.goal_id OR NEW.amount IS NOT OLD.amount OR NEW.account_id IS NOT OLD.account_id OR NEW.kind IS NOT OLD.kind BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'goal_contributions', 'update',
    json_object('id', OLD.id, 'month_id', OLD.month_id, 'goal_id', OLD.goal_id, 'amount', OLD.amount, 'account_id', OLD.account_id, 'kind', OLD.kind),
    json_object('id', NEW.id, 'month_id', NEW.month_id, 'goal_id', NEW.goal_id, 'amount', NEW.amount, 'account_id', NEW.account_id, 'kind', NEW.kind)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER goal_contributions_log_ad AFTER DELETE ON goal_contributions BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'goal_contributions', 'delete',
    json_object('id', OLD.id, 'month_id', OLD.month_id, 'goal_id', OLD.goal_id, 'amount', OLD.amount, 'account_id', OLD.account_id, 'kind', OLD.kind),
    NULL
  FROM change_context WHERE id = 1;
END;

-- month_debt_payments
CREATE TRIGGER month_debt_payments_log_ai AFTER INSERT ON month_debt_payments BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'month_debt_payments', 'insert',
    NULL,
    json_object('id', NEW.id, 'month_id', NEW.month_id, 'debt_id', NEW.debt_id, 'amount', NEW.amount, 'account_id', NEW.account_id, 'applied', NEW.applied)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER month_debt_payments_log_au AFTER UPDATE ON month_debt_payments WHEN NEW.id IS NOT OLD.id OR NEW.month_id IS NOT OLD.month_id OR NEW.debt_id IS NOT OLD.debt_id OR NEW.amount IS NOT OLD.amount OR NEW.account_id IS NOT OLD.account_id OR NEW.applied IS NOT OLD.applied BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'month_debt_payments', 'update',
    json_object('id', OLD.id, 'month_id', OLD.month_id, 'debt_id', OLD.debt_id, 'amount', OLD.amount, 'account_id', OLD.account_id, 'applied', OLD.applied),
    json_object('id', NEW.id, 'month_id', NEW.month_id, 'debt_id', NEW.debt_id, 'amount', NEW.amount, 'account_id', NEW.account_id, 'applied', NEW.applied)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER month_debt_payments_log_ad AFTER DELETE ON month_debt_payments BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'month_debt_payments', 'delete',
    json_object('id', OLD.id, 'month_id', OLD.month_id, 'debt_id', OLD.debt_id, 'amount', OLD.amount, 'account_id', OLD.account_id, 'applied', OLD.applied),
    NULL
  FROM change_context WHERE id = 1;
END;

-- transfers
CREATE TRIGGER transfers_log_ai AFTER INSERT ON transfers BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'transfers', 'insert',
    NULL,
    json_object('id', NEW.id, 'month_id', NEW.month_id, 'from_account_id', NEW.from_account_id, 'to_account_id', NEW.to_account_id, 'amount', NEW.amount, 'note', NEW.note, 'from_goal_id', NEW.from_goal_id, 'to_goal_id', NEW.to_goal_id)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER transfers_log_au AFTER UPDATE ON transfers WHEN NEW.id IS NOT OLD.id OR NEW.month_id IS NOT OLD.month_id OR NEW.from_account_id IS NOT OLD.from_account_id OR NEW.to_account_id IS NOT OLD.to_account_id OR NEW.amount IS NOT OLD.amount OR NEW.note IS NOT OLD.note OR NEW.from_goal_id IS NOT OLD.from_goal_id OR NEW.to_goal_id IS NOT OLD.to_goal_id BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'transfers', 'update',
    json_object('id', OLD.id, 'month_id', OLD.month_id, 'from_account_id', OLD.from_account_id, 'to_account_id', OLD.to_account_id, 'amount', OLD.amount, 'note', OLD.note, 'from_goal_id', OLD.from_goal_id, 'to_goal_id', OLD.to_goal_id),
    json_object('id', NEW.id, 'month_id', NEW.month_id, 'from_account_id', NEW.from_account_id, 'to_account_id', NEW.to_account_id, 'amount', NEW.amount, 'note', NEW.note, 'from_goal_id', NEW.from_goal_id, 'to_goal_id', NEW.to_goal_id)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER transfers_log_ad AFTER DELETE ON transfers BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'transfers', 'delete',
    json_object('id', OLD.id, 'month_id', OLD.month_id, 'from_account_id', OLD.from_account_id, 'to_account_id', OLD.to_account_id, 'amount', OLD.amount, 'note', OLD.note, 'from_goal_id', OLD.from_goal_id, 'to_goal_id', OLD.to_goal_id),
    NULL
  FROM change_context WHERE id = 1;
END;

-- debt_history
CREATE TRIGGER debt_history_log_ai AFTER INSERT ON debt_history BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debt_history', 'insert',
    NULL,
    json_object('id', NEW.id, 'debt_id', NEW.debt_id, 'month_label', NEW.month_label, 'previous_balance', NEW.previous_balance, 'amount_paid', NEW.amount_paid, 'interest', NEW.interest, 'new_balance', NEW.new_balance, 'created_at', NEW.created_at, 'month_debt_payment_id', NEW.month_debt_payment_id)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER debt_history_log_au AFTER UPDATE ON debt_history WHEN NEW.id IS NOT OLD.id OR NEW.debt_id IS NOT OLD.debt_id OR NEW.month_label IS NOT OLD.month_label OR NEW.previous_balance IS NOT OLD.previous_balance OR NEW.amount_paid IS NOT OLD.amount_paid OR NEW.interest IS NOT OLD.interest OR NEW.new_balance IS NOT OLD.new_balance OR NEW.created_at IS NOT OLD.created_at OR NEW.month_debt_payment_id IS NOT OLD.month_debt_payment_id BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debt_history', 'update',
    json_object('id', OLD.id, 'debt_id', OLD.debt_id, 'month_label', OLD.month_label, 'previous_balance', OLD.previous_balance, 'amount_paid', OLD.amount_paid, 'interest', OLD.interest, 'new_balance', OLD.new_balance, 'created_at', OLD.created_at, 'month_debt_payment_id', OLD.month_debt_payment_id),
    json_object('id', NEW.id, 'debt_id', NEW.debt_id, 'month_label', NEW.month_label, 'previous_balance', NEW.previous_balance, 'amount_paid', NEW.amount_paid, 'interest', NEW.interest, 'new_balance', NEW.new_balance, 'created_at', NEW.created_at, 'month_debt_payment_id', NEW.month_debt_payment_id)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER debt_history_log_ad AFTER DELETE ON debt_history BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debt_history', 'delete',
    json_object('id', OLD.id, 'debt_id', OLD.debt_id, 'month_label', OLD.month_label, 'previous_balance', OLD.previous_balance, 'amount_paid', OLD.amount_paid, 'interest', OLD.interest, 'new_balance', OLD.new_balance, 'created_at', OLD.created_at, 'month_debt_payment_id', OLD.month_debt_payment_id),
    NULL
  FROM change_context WHERE id = 1;
END;

-- debt_charges
CREATE TRIGGER debt_charges_log_ai AFTER INSERT ON debt_charges BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debt_charges', 'insert',
    NULL,
    json_object('id', NEW.id, 'debt_id', NEW.debt_id, 'month_label', NEW.month_label, 'category', NEW.category, 'amount', NEW.amount, 'created_at', NEW.created_at, 'date', NEW.date)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER debt_charges_log_au AFTER UPDATE ON debt_charges WHEN NEW.id IS NOT OLD.id OR NEW.debt_id IS NOT OLD.debt_id OR NEW.month_label IS NOT OLD.month_label OR NEW.category IS NOT OLD.category OR NEW.amount IS NOT OLD.amount OR NEW.created_at IS NOT OLD.created_at OR NEW.date IS NOT OLD.date BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debt_charges', 'update',
    json_object('id', OLD.id, 'debt_id', OLD.debt_id, 'month_label', OLD.month_label, 'category', OLD.category, 'amount', OLD.amount, 'created_at', OLD.created_at, 'date', OLD.date),
    json_object('id', NEW.id, 'debt_id', NEW.debt_id, 'month_label', NEW.month_label, 'category', NEW.category, 'amount', NEW.amount, 'created_at', NEW.created_at, 'date', NEW.date)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER debt_charges_log_ad AFTER DELETE ON debt_charges BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debt_charges', 'delete',
    json_object('id', OLD.id, 'debt_id', OLD.debt_id, 'month_label', OLD.month_label, 'category', OLD.category, 'amount', OLD.amount, 'created_at', OLD.created_at, 'date', OLD.date),
    NULL
  FROM change_context WHERE id = 1;
END;

-- category_budgets
CREATE TRIGGER category_budgets_log_ai AFTER INSERT ON category_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_budgets', 'insert',
    NULL,
    json_object('category', NEW.category, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER category_budgets_log_au AFTER UPDATE ON category_budgets WHEN NEW.category IS NOT OLD.category OR NEW.amount IS NOT OLD.amount BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_budgets', 'update',
    json_object('category', OLD.category, 'amount', OLD.amount),
    json_object('category', NEW.category, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER category_budgets_log_ad AFTER DELETE ON category_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_budgets', 'delete',
    json_object('category', OLD.category, 'amount', OLD.amount),
    NULL
  FROM change_context WHERE id = 1;
END;

-- card_budgets
CREATE TRIGGER card_budgets_log_ai AFTER INSERT ON card_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'card_budgets', 'insert',
    NULL,
    json_object('category', NEW.category, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER card_budgets_log_au AFTER UPDATE ON card_budgets WHEN NEW.category IS NOT OLD.category OR NEW.amount IS NOT OLD.amount BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'card_budgets', 'update',
    json_object('category', OLD.category, 'amount', OLD.amount),
    json_object('category', NEW.category, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER card_budgets_log_ad AFTER DELETE ON card_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'card_budgets', 'delete',
    json_object('category', OLD.category, 'amount', OLD.amount),
    NULL
  FROM change_context WHERE id = 1;
END;

-- debt_budgets
CREATE TRIGGER debt_budgets_log_ai AFTER INSERT ON debt_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debt_budgets', 'insert',
    NULL,
    json_object('category', NEW.category, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER debt_budgets_log_au AFTER UPDATE ON debt_budgets WHEN NEW.category IS NOT OLD.category OR NEW.amount IS NOT OLD.amount BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debt_budgets', 'update',
    json_object('category', OLD.category, 'amount', OLD.amount),
    json_object('category', NEW.category, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER debt_budgets_log_ad AFTER DELETE ON debt_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debt_budgets', 'delete',
    json_object('category', OLD.category, 'amount', OLD.amount),
    NULL
  FROM change_context WHERE id = 1;
END;

-- combined_budgets
CREATE TRIGGER combined_budgets_log_ai AFTER INSERT ON combined_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'combined_budgets', 'insert',
    NULL,
    json_object('category', NEW.category, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER combined_budgets_log_au AFTER UPDATE ON combined_budgets WHEN NEW.category IS NOT OLD.category OR NEW.amount IS NOT OLD.amount BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'combined_budgets', 'update',
    json_object('category', OLD.category, 'amount', OLD.amount),
    json_object('category', NEW.category, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER combined_budgets_log_ad AFTER DELETE ON combined_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'combined_budgets', 'delete',
    json_object('category', OLD.category, 'amount', OLD.amount),
    NULL
  FROM change_context WHERE id = 1;
END;

-- category_groups
CREATE TRIGGER category_groups_log_ai AFTER INSERT ON category_groups BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_groups', 'insert',
    NULL,
    json_object('id', NEW.id, 'source', NEW.source, 'name', NEW.name, 'sort_order', NEW.sort_order)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER category_groups_log_au AFTER UPDATE ON category_groups WHEN NEW.id IS NOT OLD.id OR NEW.source IS NOT OLD.source OR NEW.name IS NOT OLD.name OR NEW.sort_order IS NOT OLD.sort_order BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_groups', 'update',
    json_object('id', OLD.id, 'source', OLD.source, 'name', OLD.name, 'sort_order', OLD.sort_order),
    json_object('id', NEW.id, 'source', NEW.source, 'name', NEW.name, 'sort_order', NEW.sort_order)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER category_groups_log_ad AFTER DELETE ON category_groups BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_groups', 'delete',
    json_object('id', OLD.id, 'source', OLD.source, 'name', OLD.name, 'sort_order', OLD.sort_order),
    NULL
  FROM change_context WHERE id = 1;
END;

-- category_group_members
CREATE TRIGGER category_group_members_log_ai AFTER INSERT ON category_group_members BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_group_members', 'insert',
    NULL,
    json_object('source', NEW.source, 'category', NEW.category, 'group_id', NEW.group_id)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER category_group_members_log_au AFTER UPDATE ON category_group_members WHEN NEW.source IS NOT OLD.source OR NEW.category IS NOT OLD.category OR NEW.group_id IS NOT OLD.group_id BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_group_members', 'update',
    json_object('source', OLD.source, 'category', OLD.category, 'group_id', OLD.group_id),
    json_object('source', NEW.source, 'category', NEW.category, 'group_id', NEW.group_id)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER category_group_members_log_ad AFTER DELETE ON category_group_members BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_group_members', 'delete',
    json_object('source', OLD.source, 'category', OLD.category, 'group_id', OLD.group_id),
    NULL
  FROM change_context WHERE id = 1;
END;

-- category_budget_months
CREATE TRIGGER category_budget_months_log_ai AFTER INSERT ON category_budget_months BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_budget_months', 'insert',
    NULL,
    json_object('source', NEW.source, 'category', NEW.category, 'month_label', NEW.month_label, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER category_budget_months_log_au AFTER UPDATE ON category_budget_months WHEN NEW.source IS NOT OLD.source OR NEW.category IS NOT OLD.category OR NEW.month_label IS NOT OLD.month_label OR NEW.amount IS NOT OLD.amount BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_budget_months', 'update',
    json_object('source', OLD.source, 'category', OLD.category, 'month_label', OLD.month_label, 'amount', OLD.amount),
    json_object('source', NEW.source, 'category', NEW.category, 'month_label', NEW.month_label, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER category_budget_months_log_ad AFTER DELETE ON category_budget_months BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_budget_months', 'delete',
    json_object('source', OLD.source, 'category', OLD.category, 'month_label', OLD.month_label, 'amount', OLD.amount),
    NULL
  FROM change_context WHERE id = 1;
END;

-- category_group_budgets
CREATE TRIGGER category_group_budgets_log_ai AFTER INSERT ON category_group_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_group_budgets', 'insert',
    NULL,
    json_object('group_id', NEW.group_id, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER category_group_budgets_log_au AFTER UPDATE ON category_group_budgets WHEN NEW.group_id IS NOT OLD.group_id OR NEW.amount IS NOT OLD.amount BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_group_budgets', 'update',
    json_object('group_id', OLD.group_id, 'amount', OLD.amount),
    json_object('group_id', NEW.group_id, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER category_group_budgets_log_ad AFTER DELETE ON category_group_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'category_group_budgets', 'delete',
    json_object('group_id', OLD.group_id, 'amount', OLD.amount),
    NULL
  FROM change_context WHERE id = 1;
END;

-- card_group_budgets
CREATE TRIGGER card_group_budgets_log_ai AFTER INSERT ON card_group_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'card_group_budgets', 'insert',
    NULL,
    json_object('group_id', NEW.group_id, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER card_group_budgets_log_au AFTER UPDATE ON card_group_budgets WHEN NEW.group_id IS NOT OLD.group_id OR NEW.amount IS NOT OLD.amount BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'card_group_budgets', 'update',
    json_object('group_id', OLD.group_id, 'amount', OLD.amount),
    json_object('group_id', NEW.group_id, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER card_group_budgets_log_ad AFTER DELETE ON card_group_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'card_group_budgets', 'delete',
    json_object('group_id', OLD.group_id, 'amount', OLD.amount),
    NULL
  FROM change_context WHERE id = 1;
END;

-- debt_group_budgets
CREATE TRIGGER debt_group_budgets_log_ai AFTER INSERT ON debt_group_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debt_group_budgets', 'insert',
    NULL,
    json_object('group_id', NEW.group_id, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER debt_group_budgets_log_au AFTER UPDATE ON debt_group_budgets WHEN NEW.group_id IS NOT OLD.group_id OR NEW.amount IS NOT OLD.amount BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debt_group_budgets', 'update',
    json_object('group_id', OLD.group_id, 'amount', OLD.amount),
    json_object('group_id', NEW.group_id, 'amount', NEW.amount)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER debt_group_budgets_log_ad AFTER DELETE ON debt_group_budgets BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'debt_group_budgets', 'delete',
    json_object('group_id', OLD.group_id, 'amount', OLD.amount),
    NULL
  FROM change_context WHERE id = 1;
END;

-- investment_accounts
CREATE TRIGGER investment_accounts_log_ai AFTER INSERT ON investment_accounts BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'investment_accounts', 'insert',
    NULL,
    json_object('id', NEW.id, 'name', NEW.name, 'sort_order', NEW.sort_order)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER investment_accounts_log_au AFTER UPDATE ON investment_accounts WHEN NEW.id IS NOT OLD.id OR NEW.name IS NOT OLD.name OR NEW.sort_order IS NOT OLD.sort_order BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'investment_accounts', 'update',
    json_object('id', OLD.id, 'name', OLD.name, 'sort_order', OLD.sort_order),
    json_object('id', NEW.id, 'name', NEW.name, 'sort_order', NEW.sort_order)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER investment_accounts_log_ad AFTER DELETE ON investment_accounts BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'investment_accounts', 'delete',
    json_object('id', OLD.id, 'name', OLD.name, 'sort_order', OLD.sort_order),
    NULL
  FROM change_context WHERE id = 1;
END;

-- investment_values
CREATE TRIGGER investment_values_log_ai AFTER INSERT ON investment_values BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'investment_values', 'insert',
    NULL,
    json_object('id', NEW.id, 'investment_account_id', NEW.investment_account_id, 'month_label', NEW.month_label, 'value', NEW.value)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER investment_values_log_au AFTER UPDATE ON investment_values WHEN NEW.id IS NOT OLD.id OR NEW.investment_account_id IS NOT OLD.investment_account_id OR NEW.month_label IS NOT OLD.month_label OR NEW.value IS NOT OLD.value BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'investment_values', 'update',
    json_object('id', OLD.id, 'investment_account_id', OLD.investment_account_id, 'month_label', OLD.month_label, 'value', OLD.value),
    json_object('id', NEW.id, 'investment_account_id', NEW.investment_account_id, 'month_label', NEW.month_label, 'value', NEW.value)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER investment_values_log_ad AFTER DELETE ON investment_values BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'investment_values', 'delete',
    json_object('id', OLD.id, 'investment_account_id', OLD.investment_account_id, 'month_label', OLD.month_label, 'value', OLD.value),
    NULL
  FROM change_context WHERE id = 1;
END;

-- dividends
CREATE TRIGGER dividends_log_ai AFTER INSERT ON dividends BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'dividends', 'insert',
    NULL,
    json_object('id', NEW.id, 'investment_account_id', NEW.investment_account_id, 'month_label', NEW.month_label, 'amount', NEW.amount, 'note', NEW.note, 'created_at', NEW.created_at)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER dividends_log_au AFTER UPDATE ON dividends WHEN NEW.id IS NOT OLD.id OR NEW.investment_account_id IS NOT OLD.investment_account_id OR NEW.month_label IS NOT OLD.month_label OR NEW.amount IS NOT OLD.amount OR NEW.note IS NOT OLD.note OR NEW.created_at IS NOT OLD.created_at BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'dividends', 'update',
    json_object('id', OLD.id, 'investment_account_id', OLD.investment_account_id, 'month_label', OLD.month_label, 'amount', OLD.amount, 'note', OLD.note, 'created_at', OLD.created_at),
    json_object('id', NEW.id, 'investment_account_id', NEW.investment_account_id, 'month_label', NEW.month_label, 'amount', NEW.amount, 'note', NEW.note, 'created_at', NEW.created_at)
  FROM change_context WHERE id = 1;
END;
CREATE TRIGGER dividends_log_ad AFTER DELETE ON dividends BEGIN
  INSERT INTO change_log (at, batch, label, reverts, tbl, op, old_row, new_row)
  SELECT strftime('%Y-%m-%d %H:%M:%f','now','localtime'), COALESCE(batch, lower(hex(randomblob(8)))), label, reverts, 'dividends', 'delete',
    json_object('id', OLD.id, 'investment_account_id', OLD.investment_account_id, 'month_label', OLD.month_label, 'amount', OLD.amount, 'note', OLD.note, 'created_at', OLD.created_at),
    NULL
  FROM change_context WHERE id = 1;
END;
