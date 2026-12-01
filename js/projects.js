// Projekte werden im Browser gespeichert (localStorage).
const KEY = 'spike-ide.projects.v1';

export const TEMPLATE = `from hub import light_matrix, port
import motor
import runloop

async def main():
    print("Hallo vom Hub!")
    await light_matrix.write("Hi")
    await motor.run_for_degrees(port.A, 360, 500)

runloop.run(main())
`;

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export class Projects {
  constructor(onStorageError = () => {}) {
    this.onStorageError = onStorageError;
    let data;
    try {
      data = JSON.parse(localStorage.getItem(KEY));
    } catch { /* Speicher blockiert oder kaputt */ }
    this.list = Array.isArray(data?.list) ? data.list : [];
    this.activeId = data?.activeId;
    if (!this.list.length) this.create('Mein erstes Programm', TEMPLATE);
  }

  get active() {
    return this.list.find((p) => p.id === this.activeId) ?? this.list[0];
  }

  create(name, code = TEMPLATE, slot = 0) {
    const project = { id: newId(), name, code, slot };
    this.list.push(project);
    this.activeId = project.id;
    this.save();
    return project;
  }

  update(changes) {
    Object.assign(this.active, changes);
    this.save();
  }

  select(id) {
    this.activeId = id;
    this.save();
  }

  remove(id) {
    this.list = this.list.filter((p) => p.id !== id);
    if (!this.list.length) return this.create('Neues Programm');
    if (this.activeId === id) this.activeId = this.list[0].id;
    this.save();
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ list: this.list, activeId: this.activeId }));
    } catch {
      this.onStorageError();
    }
  }
}
