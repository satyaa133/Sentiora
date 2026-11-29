import { Link } from "react-router-dom";

import { IconArrowRight, buttonClasses, cx } from "@shared/ui";
import type { ButtonSize, ButtonVariant } from "@shared/ui";

import { GET_STARTED_PATH, CHROME_STORE_URL } from "./links";

interface AddToChromeButtonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  /** An arrow after the label. */
  arrow?: boolean;
}

/** Opens the store listing once it exists; until then it says what it does: sign up. */
export default function AddToChromeButton({
  variant = "primary",
  size = "md",
  className,
  arrow = false,
}: AddToChromeButtonProps) {
  const icon = arrow ? <IconArrowRight size={18} /> : null;
  const classes = cx(buttonClasses(variant, size), className);
  if (CHROME_STORE_URL) {
    return (
      <a
        href={CHROME_STORE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={classes}
        data-echo-point=""
      >
        Add to Chrome
        {icon}
      </a>
    );
  }
  return (
    <Link to={GET_STARTED_PATH} className={classes} data-echo-point="">
      Get started free
      {icon}
    </Link>
  );
}
