import React from 'react';
import { Host, HStack, Picker, Text } from '@expo/ui/swift-ui';
import { frame, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';

export interface DurationPickerWheelsProps {
  width: number;
  hours: number;
  minutes: number;
  hourOptions: number[];
  minuteOptions: number[];
  onHoursChange: (hours: number) => void;
  onMinutesChange: (minutes: number) => void;
}

export function DurationPickerWheels({ width, hours, minutes, hourOptions, minuteOptions, onHoursChange, onMinutesChange }: DurationPickerWheelsProps) {
  const columnWidth = (width - 16) / 2;
  return (
    <Host matchContents={{ vertical: true }} seedColor="#c75a2c" style={{ width }}>
      <HStack spacing={16} alignment="center" modifiers={[frame({ width })]}>
        <Picker label="Hours" selection={hours} onSelectionChange={onHoursChange} modifiers={[pickerStyle('wheel'), frame({ width: columnWidth })]} testID="duration-hours-picker">
          {hourOptions.map(value => <Text key={value} modifiers={[tag(value)]}>{value} {value === 1 ? 'hour' : 'hours'}</Text>)}
        </Picker>
        <Picker label="Minutes" selection={minutes} onSelectionChange={onMinutesChange} modifiers={[pickerStyle('wheel'), frame({ width: columnWidth })]} testID="duration-minutes-picker">
          {minuteOptions.map(value => <Text key={value} modifiers={[tag(value)]}>{String(value).padStart(2, '0')} minutes</Text>)}
        </Picker>
      </HStack>
    </Host>
  );
}
