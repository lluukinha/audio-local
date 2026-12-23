package com.lucasdev.audiolocal

import android.os.Bundle
import com.lucasdev.audiolocal.plugin.AudioLocalNativePlugin
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(AudioLocalNativePlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
