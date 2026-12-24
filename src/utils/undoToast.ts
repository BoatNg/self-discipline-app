import { useItemStore, type ItemUndo } from '@/stores/useItemStore'
import { notifyError, notifyToast } from '@/utils/notify'

/** 「不做了 / 以后再说 / 删除」之后的提示：带「撤销」，点了把事项放回原处 */
export function notifyUndoable(message: string, undo: ItemUndo): void {
  notifyToast(message, {
    tone: 'success',
    actionLabel: '撤销',
    duration: 6000,
    onAction: () => {
      useItemStore()
        .undoItemChange(undo)
        .then(() => notifyToast('已撤销，事项回到原处', { tone: 'success' }))
        .catch((err) => notifyError(err, '撤销失败，请稍后重试'))
    }
  })
}
