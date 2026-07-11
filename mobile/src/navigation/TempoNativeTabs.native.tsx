import React, { ReactNode, useEffect, useState } from 'react';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeBottomTabNavigator } from '@react-navigation/bottom-tabs/unstable';

export type TempoTabScreen = 'dashboard' | 'log' | 'recovery' | 'profile';

type TabParamList = {
  dashboard: undefined;
  log: undefined;
  recovery: undefined;
  profile: undefined;
};

type Props = {
  screen: TempoTabScreen;
  onNavigate: (screen: TempoTabScreen) => void;
  dashboard: ReactNode;
  log: ReactNode;
  recovery: ReactNode;
  profile: ReactNode;
};

const Tab = createNativeBottomTabNavigator<TabParamList>();

const tabOptions = {
  dashboard: { label: 'Home', defaultIcon: 'house', selectedIcon: 'house' },
  log: { label: 'Reps', defaultIcon: 'list.bullet', selectedIcon: 'list.bullet' },
  recovery: { label: 'Reset', defaultIcon: 'heart', selectedIcon: 'heart.fill' },
  profile: { label: 'You', defaultIcon: 'person', selectedIcon: 'person.fill' },
} as const;

export function TempoNativeTabs({ screen, onNavigate, dashboard, log, recovery, profile }: Props) {
  const navigationRef = useNavigationContainerRef<TabParamList>();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (ready && navigationRef.getCurrentRoute()?.name !== screen) {
      navigationRef.navigate(screen);
    }
  }, [navigationRef, ready, screen]);

  const screens = { dashboard, log, recovery, profile };

  return (
    <NavigationContainer ref={navigationRef} onReady={() => setReady(true)}>
      <Tab.Navigator
        initialRouteName={screen}
        screenOptions={{
          headerShown: false,
          lazy: false,
          tabBarActiveTintColor: '#a33028',
          tabBarControllerMode: 'tabBar',
          tabBarMinimizeBehavior: 'none',
        }}
      >
        {(Object.keys(tabOptions) as TempoTabScreen[]).map(name => {
          const options = tabOptions[name];
          return (
            <Tab.Screen
              key={name}
              name={name}
              listeners={{ focus: () => onNavigate(name) }}
              options={{
                tabBarLabel: options.label,
                tabBarIcon: ({ focused }) => name === 'dashboard'
                  ? {
                      type: 'image',
                      source: focused
                        ? require('../../assets/navigation/home-simple-filled.png')
                        : require('../../assets/navigation/home-simple.png'),
                    }
                  : {
                      type: 'sfSymbol',
                      name: focused ? options.selectedIcon : options.defaultIcon,
                    },
              }}
            >
              {() => screens[name]}
            </Tab.Screen>
          );
        })}
      </Tab.Navigator>
    </NavigationContainer>
  );
}
