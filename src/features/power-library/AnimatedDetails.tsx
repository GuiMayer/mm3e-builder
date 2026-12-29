import { useRef, type MouseEvent, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import './animatedDetails.css';

export function AnimatedDetails({ summary, children, className = '' }: {
  summary: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const animation = useRef<Animation | null>(null);
  const intendedOpen = useRef(false);
  function toggle(event: MouseEvent<HTMLElement>) {
    const element = details.current;
    if (!element) return;
    event.preventDefault();
    const opening = !intendedOpen.current;
    intendedOpen.current = opening;
    element.dataset.expanded = String(opening);
    const start = element.getBoundingClientRect().height;
    animation.current?.cancel();
    if (opening) element.open = true;
    const content = element.querySelector<HTMLElement>(':scope > .animated-details__content');
    if (!content) return;
    const end = opening ? element.scrollHeight : element.querySelector('summary')!.getBoundingClientRect().height;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      element.open = opening;
      element.style.overflow = '';
      animation.current = null;
      return;
    }
    element.style.overflow = 'hidden';
    const current = element.animate([{ height: start + 'px' }, { height: end + 'px' }], {
      duration: 240, easing: 'cubic-bezier(.22,.8,.25,1)',
    });
    animation.current = current;
    current.onfinish = () => {
      element.open = opening;
      element.style.overflow = '';
      animation.current = null;
    };
  }
  return <details ref={details} className={`animated-details ${className}`}>
    <summary onClick={toggle}><ChevronRight size={15} aria-hidden="true"/>{summary}</summary>
    <div className="animated-details__content">{children}</div>
  </details>;
}
