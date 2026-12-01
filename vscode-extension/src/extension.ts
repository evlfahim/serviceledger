import * as vscode from 'vscode';
import type { Service } from 'serviceledger';
type Core = typeof import('serviceledger');
let core: Core | undefined;

let store: import('serviceledger').ServiceStore | undefined;

function getStore(): import('serviceledger').ServiceStore {
  if (!store) {
    const dbPath = process.env.SERVICELEDGER_DB || 'serviceledger.db';
    store = new core!.ServiceStore(dbPath);
  }
  return store;
}

class ServiceItem extends vscode.TreeItem {
  constructor(public readonly service: Service, public readonly nextAction: string) {
    super(service.name, vscode.TreeItemCollapsibleState.None);
    this.description = service.owner ?? 'unassigned';
    this.tooltip = `${service.name}\nOwner: ${service.owner ?? 'unassigned'}\nNext: ${nextAction}`;
    this.contextValue = 'service';
  }
}

class ServiceTreeProvider implements vscode.TreeDataProvider<ServiceItem> {
  getTreeItem(item: ServiceItem): vscode.TreeItem { return item; }
  getChildren(): ServiceItem[] {
    const s = getStore();
    return s.list().map((svc) => {
      const latest = s.latestHealthCheck(svc.id);
      const action = core!.computeNextAction(svc, latest ? { ok: !!latest.ok, checkedAt: latest.checked_at ?? latest.checkedAt ?? '', message: latest.message ?? '' } : null);
      return new ServiceItem(svc, action.action);
    });
  }
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  core = await import('serviceledger');
  const provider = new ServiceTreeProvider();
  vscode.window.registerTreeDataProvider('serviceledger.services', provider);

  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBar.command = 'serviceledger.showNextAction';
  const refreshStatus = () => {
    try {
      const s = getStore();
      const services = s.list();
      const failing = services.filter((svc) => {
        const latest = s.latestHealthCheck(svc.id);
        return latest && !latest.ok;
      }).length;
      statusBar.text = `$(pulse) ServiceLedger: ${services.length} services${failing ? `, ${failing} failing` : ''}`;
      statusBar.show();
    } catch {
      statusBar.hide();
    }
  };
  refreshStatus();

  context.subscriptions.push(
    statusBar,
    vscode.commands.registerCommand('serviceledger.showNextAction', () => {
      const s = getStore();
      const services = s.list();
      if (services.length === 0) { vscode.window.showInformationMessage('ServiceLedger: no services registered.'); return; }
      const items = services.map((svc) => {
        const latest = s.latestHealthCheck(svc.id);
        const action = core!.computeNextAction(svc, latest ? { ok: !!latest.ok, checkedAt: latest.checked_at ?? latest.checkedAt ?? '', message: latest.message ?? '' } : null);
        return `${svc.name}: ${action.action}`;
      });
      vscode.window.showInformationMessage(`ServiceLedger next actions:\n${items.join('\n')}`);
    }),
    vscode.commands.registerCommand('serviceledger.listServices', () => {
      const s = getStore();
      const services = s.list();
      const lines = services.map((svc) => `${svc.name} (${svc.owner ?? 'unassigned'})`);
      vscode.window.showInformationMessage(lines.length ? `ServiceLedger services:\n${lines.join('\n')}` : 'ServiceLedger: no services registered.');
    }),
  );
}

export function deactivate(): void {
  store?.close();
  store = undefined;
}
