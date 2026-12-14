import React, { useEffect, useRef } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import { Theme } from '@/constants/theme'

interface Props {
  visible: boolean
  onClose: () => void
  onScanned: (data: string) => void
}

export function QrScannerModal({ visible, onClose, onScanned }: Props) {
  const [permission, requestPermission] = useCameraPermissions()
  const scanLockRef = useRef(false)

  useEffect(() => {
    if (visible) {
      scanLockRef.current = false
    }
  }, [visible])

  function handleBarcode({ data }: { data: string }) {
    if (scanLockRef.current || !data) return
    scanLockRef.current = true
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})
    onScanned(data)
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.topBar}>
          <Text style={styles.title}>Scan Token QR</Text>
          <Pressable onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>

        {!permission?.granted ? (
          <View style={styles.permBox}>
            <Text style={styles.permText}>
              KAMI uses your phone camera to scan Solana token QR codes before you buy.
            </Text>
            <Pressable onPress={requestPermission} style={styles.permBtn}>
              <Text style={styles.permBtnText}>Allow Camera Access</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={handleBarcode}
            />
            <View style={styles.reticle} />
            <Text style={styles.hint}>Point at any Solana token address or CoinGecko/Solscan QR</Text>
          </View>
        )}
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.bgCanvas,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 52,
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderColor: Theme.borderSubtle,
  },
  title: {
    color: Theme.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  closeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Theme.borderStrong,
  },
  closeText: {
    color: Theme.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  permBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 16,
  },
  permText: {
    color: Theme.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  permBtn: {
    backgroundColor: Theme.textPrimary,
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  permBtnText: {
    color: Theme.bgCanvas,
    fontSize: 14,
    fontWeight: '700',
  },
  cameraWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticle: {
    width: 240,
    height: 240,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Theme.textPrimary,
    backgroundColor: 'transparent',
  },
  hint: {
    position: 'absolute',
    bottom: 48,
    color: Theme.textPrimary,
    backgroundColor: 'rgba(7, 8, 10, 0.78)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: '600',
  },
})
