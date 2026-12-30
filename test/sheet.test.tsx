import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Sheet } from '@/components/Sheet';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 40, left: 0, right: 0, bottom: 20 },
};

async function renderSheet(onClose = jest.fn()) {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Sheet visible title="Title" closeLabel="Close" onClose={onClose}>
        <Text>Body</Text>
      </Sheet>
    </SafeAreaProvider>,
  );
  return onClose;
}

afterEach(() => jest.restoreAllMocks());

// Android draws the sheet under the system bars; iOS's page sheet already starts below them.
it.each([
  ['android', 40],
  ['ios', 0],
] as const)('keeps clear of the system bars on %s', async (os, paddingTop) => {
  jest.replaceProperty(Platform, 'OS', os);
  await renderSheet();
  expect(StyleSheet.flatten(screen.getByTestId('sheet').props.style)).toMatchObject({
    paddingTop,
    paddingBottom: 20,
  });
});

it('closes from its header', async () => {
  const onClose = await renderSheet();
  expect(screen.getByText('Title')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
