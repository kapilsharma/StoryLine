import { contextBridge, ipcRenderer } from 'electron'
import type { AppApi } from '@shared/ipc'
import type { ProjectChange } from '@shared/changes'
import type { MenuCommand } from '@shared/menu'

/**
 * The bridge between the renderer and the main-process services. Implements
 * the `AppApi` contract over `ipcRenderer.invoke` / `.on`.
 */
const api: AppApi = {
  getConfig: () => ipcRenderer.invoke('config:get'),
  updateSettings: (settings) => ipcRenderer.invoke('config:updateSettings', settings),

  createProject: () => ipcRenderer.invoke('project:create'),
  pickProject: () => ipcRenderer.invoke('project:pick'),
  openProject: (root) => ipcRenderer.invoke('project:open', root),
  reloadProject: (root) => ipcRenderer.invoke('project:reload', root),
  reloadChanges: (root, changes) => ipcRenderer.invoke('project:reloadChanges', root, changes),
  removeRecent: (root) => ipcRenderer.invoke('project:removeRecent', root),
  saveProjectMeta: (root, meta) => ipcRenderer.invoke('project:saveMeta', root, meta),
  saveFamilyColours: (root, families) => ipcRenderer.invoke('project:saveFamilies', root, families),

  saveCharacter: (root, boardId, character, addToBoard) =>
    ipcRenderer.invoke('character:save', root, boardId, character, addToBoard ?? false),
  addCharacters: (root, boardId, characters) =>
    ipcRenderer.invoke('character:addMany', root, boardId, characters),
  deleteCharacter: (root, boardId, id) => ipcRenderer.invoke('character:delete', root, boardId, id),
  mergeCharacters: (root, keepId, dropId) => ipcRenderer.invoke('character:merge', root, keepId, dropId),
  renameCharacter: (root, boardId, oldId, newName) =>
    ipcRenderer.invoke('character:rename', root, boardId, oldId, newName),
  setChildren: (root, boardId, parentId, childIds) =>
    ipcRenderer.invoke('character:setChildren', root, boardId, parentId, childIds),

  savePlace: (root, place) => ipcRenderer.invoke('place:save', root, place),
  deletePlace: (root, id) => ipcRenderer.invoke('place:delete', root, id),

  saveTimelineUnit: (root, boardId, unit) => ipcRenderer.invoke('timeline:save', root, boardId, unit),
  deleteTimelineUnit: (root, boardId, id) => ipcRenderer.invoke('timeline:delete', root, boardId, id),

  saveColumnGroup: (root, boardId, group) => ipcRenderer.invoke('colgroup:save', root, boardId, group),
  saveColumnGroupDates: (root, boardId, id, dates) => ipcRenderer.invoke('colgroup:dates', root, boardId, id, dates),
  deleteColumnGroup: (root, boardId, id) => ipcRenderer.invoke('colgroup:delete', root, boardId, id),
  reorderColumns: (root, boardId, parentId, order) =>
    ipcRenderer.invoke('columns:reorder', root, boardId, parentId, order),
  moveColumn: (root, boardId, ref, newParentId, index) =>
    ipcRenderer.invoke('columns:move', root, boardId, ref, newParentId, index),
  wrapColumnInGroup: (root, boardId, unitId, label, moveNote) =>
    ipcRenderer.invoke('colgroup:wrap', root, boardId, unitId, label, moveNote),
  addColumnOutline: (root, boardId, items) => ipcRenderer.invoke('columns:addOutline', root, boardId, items),

  saveNote: (root, boardId, note) => ipcRenderer.invoke('note:save', root, boardId, note),
  deleteNote: (root, boardId, id) => ipcRenderer.invoke('note:delete', root, boardId, id),
  getNote: (root, boardId, id) => ipcRenderer.invoke('note:get', root, boardId, id),
  renameNote: (root, boardId, oldId, newName) =>
    ipcRenderer.invoke('note:rename', root, boardId, oldId, newName),

  getEntityBody: (root, boardId, kind, id) => ipcRenderer.invoke('entity:getBody', root, boardId, kind, id),
  saveEntityBody: (root, boardId, kind, id, body) =>
    ipcRenderer.invoke('entity:saveBody', root, boardId, kind, id, body),

  saveBoard: (root, board) => ipcRenderer.invoke('board:save', root, board),
  createBoard: (root, name) => ipcRenderer.invoke('board:create', root, name),
  renameBoard: (root, id, name) => ipcRenderer.invoke('board:rename', root, id, name),
  deleteBoard: (root, id) => ipcRenderer.invoke('board:delete', root, id),
  reorderBoards: (root, orderedIds) => ipcRenderer.invoke('board:reorder', root, orderedIds),

  saveView: (root, boardId, view) => ipcRenderer.invoke('view:save', root, boardId, view),
  createView: (root, boardId, name, rootCharacterId, mode) =>
    ipcRenderer.invoke('view:create', root, boardId, name, rootCharacterId ?? null, mode ?? 'freeflow'),
  duplicateView: (root, boardId, id, name) =>
    ipcRenderer.invoke('view:duplicate', root, boardId, id, name),
  renameView: (root, boardId, id, name) => ipcRenderer.invoke('view:rename', root, boardId, id, name),
  deleteView: (root, boardId, id) => ipcRenderer.invoke('view:delete', root, boardId, id),
  reorderViews: (root, boardId, orderedIds) =>
    ipcRenderer.invoke('view:reorder', root, boardId, orderedIds),

  searchNotes: (root, query, scope) => ipcRenderer.invoke('search:notes', root, query, scope),

  importAsset: (root, boardId, file) => ipcRenderer.invoke('asset:import', root, boardId, file),
  listImageAssets: (root, boardId) => ipcRenderer.invoke('asset:listImages', root, boardId),
  pickAsset: (root, boardId, imagesOnly) => ipcRenderer.invoke('asset:pick', root, boardId, imagesOnly),

  createCard: (root, input) => ipcRenderer.invoke('card:create', root, input),
  updateCard: (root, boardId, card) => ipcRenderer.invoke('card:update', root, boardId, card),
  deleteCard: (root, boardId, cardId) => ipcRenderer.invoke('card:delete', root, boardId, cardId),

  onProjectChange: (listener: (change: ProjectChange) => void) => {
    const handler = (_e: unknown, change: ProjectChange): void => listener(change)
    ipcRenderer.on('project:change', handler)
    return () => ipcRenderer.removeListener('project:change', handler)
  },

  setMenuState: (state) => ipcRenderer.send('menu:state', state),
  onMenuCommand: (listener: (command: MenuCommand) => void) => {
    const handler = (_e: unknown, command: MenuCommand): void => listener(command)
    ipcRenderer.on('menu:command', handler)
    return () => ipcRenderer.removeListener('menu:command', handler)
  },

  exportStaticSite: (root) => ipcRenderer.invoke('static:export', root),
  exportDocument: (root, boardId, options) =>
    ipcRenderer.invoke('doc:export', root, boardId, options)
}

export type Api = AppApi

try {
  contextBridge.exposeInMainWorld('api', api)
} catch (error) {
  console.error('Failed to expose preload API:', error)
}
