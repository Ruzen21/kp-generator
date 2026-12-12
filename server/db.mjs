import fs from 'node:fs/promises';
import path from 'node:path';

export const DEFAULT_CONTACTS = [
  {
    id: 'director',
    label: 'Дарья Куликова (Директор)',
    name: 'Дарья Ильинична Куликова',
    role: 'генеральный директор ООО «МиксПроЭксперт»',
    phone: '+7 (922) 618-76-96',
    email: 'kd2101@mail.ru',
    site: 'mpe-ekb.ru',
    quote: '«Лучшая награда для нас — довольный клиент, который рекомендует нас коллегам и знакомым»',
    showPhoto: true,
  },
  {
    id: 'client-service',
    label: 'Отдел по работе с клиентами',
    name: 'Отдел по работе с клиентами',
    role: 'сопровождение и расчёт объектов «МиксПроЭксперт»',
    phone: '+7 (922) 618-76-96',
    email: 'kd2101@mail.ru',
    site: 'mpe-ekb.ru',
    quote: '«Оперативно выезжаем на объект, согласуем график, контрольные точки и запускаем уборку без сбоев»',
    showPhoto: false,
  },
  {
    id: 'manager',
    label: 'Менеджер проектов (Александра)',
    name: 'Александра',
    role: 'менеджер по работе с корпоративными клиентами «МиксПроЭксперт»',
    phone: '+7 (922) 618-76-96',
    email: 'kd2101@mail.ru',
    site: 'mpe-ekb.ru',
    quote: '«Подготовим расчёт под ваш график и обеспечим плавный запуск команды на объекте»',
    showPhoto: false,
  },
];

export class FileStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.storePath = path.join(dataDir, 'store.json');
    this.data = null;
    this.writeQueue = Promise.resolve();
  }

  async init(seedProposals = []) {
    await fs.mkdir(this.dataDir, { recursive: true });
    try {
      const raw = await fs.readFile(this.storePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.proposals)) {
        this.data = {
          proposals: parsed.proposals,
          contacts: Array.isArray(parsed.contacts) && parsed.contacts.length
            ? parsed.contacts
            : structuredClone(DEFAULT_CONTACTS),
        };
        return this.data;
      }
    } catch {
      // Первый запуск — создаём начальную базу
    }

    this.data = {
      proposals: structuredClone(seedProposals),
      contacts: structuredClone(DEFAULT_CONTACTS),
    };
    await this.flush();
    return this.data;
  }

  async flush() {
    const payload = JSON.stringify(this.data, null, 2);
    const tmpPath = `${this.storePath}.${process.pid}.${Date.now()}.tmp`;
    this.writeQueue = this.writeQueue.then(async () => {
      await fs.writeFile(tmpPath, payload, 'utf8');
      await fs.rename(tmpPath, this.storePath);
    });
    return this.writeQueue;
  }

  getState() {
    return this.data;
  }

  async upsertProposal(proposal) {
    if (!proposal || !proposal.id) throw new Error('Proposal id is required');
    const idx = this.data.proposals.findIndex((p) => p.id === proposal.id);
    const stamped = {
      ...proposal,
      updatedAtIso: new Date().toISOString(),
    };
    if (idx >= 0) {
      this.data.proposals[idx] = stamped;
    } else {
      this.data.proposals.unshift(stamped);
    }
    await this.flush();
    return stamped;
  }

  async deleteProposal(id) {
    if (this.data.proposals.length <= 1) {
      throw new Error('Cannot delete the last proposal');
    }
    this.data.proposals = this.data.proposals.filter((p) => p.id !== id);
    await this.flush();
    return true;
  }

  async saveContacts(contacts) {
    if (!Array.isArray(contacts) || !contacts.length) {
      throw new Error('Contacts array cannot be empty');
    }
    this.data.contacts = contacts;
    await this.flush();
    return this.data.contacts;
  }
}
