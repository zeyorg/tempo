import React from 'react';
import { Picker } from '@react-native-picker/picker';
import { Platform, View } from 'react-native';
import type { DurationPickerWheelsProps } from './DurationPickerWheels.ios';

export function DurationPickerWheels({ width, hours, minutes, hourOptions, minuteOptions, onHoursChange, onMinutesChange }: DurationPickerWheelsProps) {
  const columnWidth = (width - 16) / 2;
  return (
    <View style={{ width, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Picker
          selectedValue={hours}
          onValueChange={value => onHoursChange(Number(value))}
          accessibilityLabel="Hours"
          testID="duration-hours-picker"
          style={{ width: columnWidth }}
        >
          {hourOptions.map(value => <Picker.Item key={value} label={Platform.OS === 'android' ? String(value) : `${value} ${value === 1 ? 'hour' : 'hours'}`} value={value} />)}
        </Picker>
        <Picker
          selectedValue={minutes}
          onValueChange={value => onMinutesChange(Number(value))}
          accessibilityLabel="Minutes"
          testID="duration-minutes-picker"
          style={{ width: columnWidth }}
        >
          {minuteOptions.map(value => <Picker.Item key={value} label={Platform.OS === 'android' ? String(value).padStart(2, '0') : `${String(value).padStart(2, '0')} minutes`} value={value} />)}
        </Picker>
    </View>
  );
}
