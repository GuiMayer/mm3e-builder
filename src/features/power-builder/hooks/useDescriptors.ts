import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { ICharacterPower } from '../../../entities/types';
import { applyDescriptor, hasDuplicateDescriptor, normalizeDescriptor } from '../powerBuilderModel';

export function useDescriptors(power: ICharacterPower, setPower: Dispatch<SetStateAction<ICharacterPower>>) {
  const [descriptorInput, setDescriptorInput] = useState('');
  const [selectedDescriptorIndex, setSelectedDescriptorIndex] = useState<number | null>(null);
  const descriptorInputRef = useRef<HTMLInputElement>(null);
  const descriptors = power.descriptors ?? [];
  const normalizedDescriptorInput = normalizeDescriptor(descriptorInput);
  const hasDescriptorConflict = hasDuplicateDescriptor(
    descriptors,
    normalizedDescriptorInput,
    selectedDescriptorIndex,
  );
  const canApplyDescriptor = Boolean(normalizedDescriptorInput) && !hasDescriptorConflict;

  function focusDescriptorInput(selectText = false) {
    requestAnimationFrame(() => {
      descriptorInputRef.current?.focus();
      if (selectText) descriptorInputRef.current?.select();
    });
  }

  function selectDescriptor(index: number) {
    setSelectedDescriptorIndex(index);
    setDescriptorInput(descriptors[index] ?? '');
    focusDescriptorInput(true);
  }

  function applyCurrentDescriptor() {
    if (!canApplyDescriptor) return;

    setPower((current) => ({
      ...current,
      descriptors: applyDescriptor(current.descriptors ?? [], descriptorInput, selectedDescriptorIndex),
    }));
    setDescriptorInput('');
    setSelectedDescriptorIndex(null);
    focusDescriptorInput();
  }

  function removeDescriptor(index: number) {
    setPower((current) => ({
      ...current,
      descriptors: (current.descriptors ?? []).filter((_, descriptorIndex) => descriptorIndex !== index),
    }));

    if (selectedDescriptorIndex === index) {
      setSelectedDescriptorIndex(null);
      setDescriptorInput('');
      focusDescriptorInput();
    } else if (selectedDescriptorIndex !== null && selectedDescriptorIndex > index) {
      setSelectedDescriptorIndex(selectedDescriptorIndex - 1);
    }
  }

  const hasPendingText = Boolean(
    descriptorInput.trim() && descriptorInput !== descriptors[selectedDescriptorIndex ?? -1],
  );
  return {
    descriptors,
    descriptorInput,
    descriptorInputRef,
    selectedDescriptorIndex,
    setDescriptorInput,
    selectDescriptor,
    removeDescriptor,
    applyCurrentDescriptor,
    canApplyDescriptor,
    hasPendingText,
  };
}
