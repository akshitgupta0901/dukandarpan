import { alertSeverity } from "../lib/alert-focus.mjs";
import Icon from "./Icon";

/** A thin down-trend line for drops, a thin warning sign for being overtaken. Renders nothing for an unknown type. */
export default function AlertIcon({ type }) {
  const { icon, tone } = alertSeverity(type);
  if (!icon) return null;
  return <Icon name={icon} size={16} className={`alert-icon alert-icon-${tone}`} />;
}
