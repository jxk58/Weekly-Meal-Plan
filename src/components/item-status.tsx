import type {InventoryAlert} from '@/lib/inventory'

const ALERT_CLASS: Record<InventoryAlert, string> = {
  expired: 'font-semibold text-danger',
  expiring: 'font-semibold text-warning',
  longInFridge: 'font-semibold text-warning',
}

type ItemStatusProps = {alert: InventoryAlert | null; label: string}

/** An inventory item's expiration or fridge-age label, flagged red or amber when it needs use. */
export const ItemStatus: React.FC<ItemStatusProps> = ({alert, label}) => {
  if (!alert) return <span className="text-muted">{label}</span>
  return (
    <span className={ALERT_CLASS[alert]}>
      <span aria-hidden="true">⚠ </span>
      {label}
    </span>
  )
}
