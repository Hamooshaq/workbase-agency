CREATE SCHEMA IF NOT EXISTS workbase;
CREATE TABLE IF NOT EXISTS workbase.workspaces (
 id uuid PRIMARY KEY, name text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now() + interval '48 hours'
);
CREATE TABLE IF NOT EXISTS workbase.members (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES workbase.workspaces ON DELETE CASCADE,
 name text NOT NULL, email text NOT NULL, role text NOT NULL CHECK(role IN ('owner','manager','member')), title text NOT NULL,
 UNIQUE(workspace_id,id), UNIQUE(workspace_id,email)
);
CREATE TABLE IF NOT EXISTS workbase.sessions (
 token_hash text PRIMARY KEY, workspace_id uuid NOT NULL, member_id uuid NOT NULL, expires_at timestamptz NOT NULL,
 FOREIGN KEY(workspace_id,member_id) REFERENCES workbase.members(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS workbase.clients (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES workbase.workspaces ON DELETE CASCADE,
 name text NOT NULL, contact_name text NOT NULL, email text NOT NULL, industry text NOT NULL, notes text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')), UNIQUE(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS workbase.projects (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL, client_id uuid NOT NULL, name text NOT NULL, description text NOT NULL,
 budget integer NOT NULL CHECK(budget BETWEEN 0 AND 2000000000), due_date date NOT NULL,
 status text NOT NULL CHECK(status IN ('planned','active','on_hold','completed')),
 UNIQUE(workspace_id,id), FOREIGN KEY(workspace_id,client_id) REFERENCES workbase.clients(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS workbase.project_members (
 workspace_id uuid NOT NULL, project_id uuid NOT NULL, member_id uuid NOT NULL,
 PRIMARY KEY(workspace_id,project_id,member_id),
 FOREIGN KEY(workspace_id,project_id) REFERENCES workbase.projects(workspace_id,id) ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,member_id) REFERENCES workbase.members(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS workbase.milestones (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL, project_id uuid NOT NULL, name text NOT NULL, due_date date NOT NULL, completed boolean NOT NULL DEFAULT false,
 UNIQUE(workspace_id,id), FOREIGN KEY(workspace_id,project_id) REFERENCES workbase.projects(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS workbase.tasks (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL, project_id uuid NOT NULL, assignee_id uuid NOT NULL,
 title text NOT NULL, description text NOT NULL DEFAULT '', due_date date NOT NULL,
 priority text NOT NULL CHECK(priority IN ('low','medium','high')), status text NOT NULL CHECK(status IN ('backlog','in_progress','review','done')),
 UNIQUE(workspace_id,id), FOREIGN KEY(workspace_id,project_id) REFERENCES workbase.projects(workspace_id,id) ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,assignee_id) REFERENCES workbase.members(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS workbase.invoices (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL, project_id uuid NOT NULL, number text NOT NULL,
 due_date date NOT NULL, status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','sent','paid','void')),
 tax_basis_points integer NOT NULL CHECK(tax_basis_points BETWEEN 0 AND 2500),
 subtotal integer NOT NULL CHECK(subtotal >= 0), tax integer NOT NULL CHECK(tax >= 0), total integer NOT NULL CHECK(total >= 0),
 created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz,
 UNIQUE(workspace_id,id), UNIQUE(workspace_id,number), CHECK(total = subtotal + tax),
 FOREIGN KEY(workspace_id,project_id) REFERENCES workbase.projects(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS workbase.invoice_items (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL, invoice_id uuid NOT NULL,
 description text NOT NULL, quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 10000), unit_price integer NOT NULL CHECK(unit_price >= 0),
 FOREIGN KEY(workspace_id,invoice_id) REFERENCES workbase.invoices(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS workbase.activity (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES workbase.workspaces ON DELETE CASCADE,
 actor text NOT NULL, message text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS projects_workspace ON workbase.projects(workspace_id);
CREATE INDEX IF NOT EXISTS tasks_workspace ON workbase.tasks(workspace_id,project_id);
CREATE INDEX IF NOT EXISTS invoices_workspace ON workbase.invoices(workspace_id,status);
CREATE INDEX IF NOT EXISTS activity_workspace ON workbase.activity(workspace_id,created_at);
CREATE INDEX IF NOT EXISTS sessions_expiry ON workbase.sessions(expires_at);
