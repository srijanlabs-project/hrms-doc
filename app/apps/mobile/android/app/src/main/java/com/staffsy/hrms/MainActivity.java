package com.staffsy.hrms;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Local (non-npm) plugins must be registered before super.onCreate() builds the Bridge.
        registerPlugin(StaffsyNativePlugin.class);
        super.onCreate(savedInstanceState);
        // Blocks screenshots and the recent-apps thumbnail (default ON for release builds; user-toggleable in Settings).
        StaffsyNativePlugin.applySecureScreen(this, StaffsyNativePlugin.secureScreenEnabled(this));
        EdgeToEdge.enable(this);
    }
}
